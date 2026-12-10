use super::*;
use crate::raw::{BitAlignment, Endianness, Packing, calculate_layout};
use std::cell::Cell;

fn fixture(cfa: CfaPattern, phase: (u8, u8), width: u32, height: u32) -> (RawDescriptor, Vec<u8>) {
    let descriptor = RawDescriptor {
        width,
        height,
        bit_depth: 10,
        packing: Packing::Unpacked16,
        endianness: Endianness::Little,
        bit_alignment: BitAlignment::Lsb,
        cfa,
        cfa_phase_x: phase.0,
        cfa_phase_y: phase.1,
        ..RawDescriptor::default()
    };
    let mut data = Vec::new();
    for y in 0..height {
        for x in 0..width {
            let value: u16 = match cfa_site_with_phase(cfa, phase.0, phase.1, x, y) {
                CfaSite::Red => 164,
                CfaSite::Blue => 114,
                _ => 264,
            };
            data.extend_from_slice(&value.to_le_bytes());
        }
    }
    (descriptor, data)
}

fn request() -> WhiteBalanceRequest {
    WhiteBalanceRequest {
        preview_offset: 0,
        generation: 7,
        white_balance_revision: 11,
        frame: 0,
        black_point: 64,
        roi: None,
    }
}

fn estimate(
    descriptor: &RawDescriptor,
    data: &[u8],
    request: &WhiteBalanceRequest,
) -> Result<WhiteBalanceResult, String> {
    let (layout, _) = calculate_layout(descriptor, data.len() as u64);
    estimate_white_balance(data, descriptor, &layout, request, || true)
}

#[test]
fn known_neutral_patch_recovers_gains_for_every_bayer_quad_pattern_and_phase() {
    for cfa in [
        CfaPattern::Rggb,
        CfaPattern::Bggr,
        CfaPattern::Gbrg,
        CfaPattern::Grbg,
        CfaPattern::Qrggb,
        CfaPattern::Qbggr,
        CfaPattern::Qgbrg,
        CfaPattern::Qgrbg,
    ] {
        for x in 0..cfa_period(cfa) as u8 {
            for y in 0..cfa_period(cfa) as u8 {
                let (descriptor, data) = fixture(cfa, (x, y), 32, 32);
                let result = estimate(&descriptor, &data, &request()).unwrap();
                assert_eq!(
                    result.white_balance,
                    DisplayWhiteBalance {
                        red: 2.0,
                        blue: 4.0
                    }
                );
                assert_eq!(result.valid_samples, [256, 512, 256]);
                assert_eq!(result.generation, 7);
                assert_eq!(result.white_balance_revision, 11);
            }
        }
    }
}

#[test]
fn roi_uses_absolute_coordinates_and_only_its_complete_cfa_blocks() {
    let (descriptor, mut data) = fixture(CfaPattern::Qrggb, (1, 3), 32, 32);
    for y in 0..32 {
        for x in 16..32 {
            let offset = ((y * 32 + x) * 2) as usize;
            data[offset..offset + 2].copy_from_slice(&464u16.to_le_bytes());
        }
    }
    let mut query = request();
    query.roi = Some(AnalysisRect {
        x: 1,
        y: 3,
        width: 15,
        height: 25,
    });
    let result = estimate(&descriptor, &data, &query).unwrap();
    assert_eq!(
        result.white_balance,
        DisplayWhiteBalance {
            red: 2.0,
            blue: 4.0
        }
    );
    assert_eq!(result.roi, query.roi.unwrap());
    assert_eq!(result.sampled_pixels, 3 * 6 * 16);
}

#[test]
fn sampling_is_bounded_and_results_do_not_need_histograms_or_profiles() {
    let (descriptor, data) = fixture(CfaPattern::Rggb, (0, 0), 2050, 2050);
    let result = estimate(&descriptor, &data, &request()).unwrap();
    assert!(result.sampled_pixels <= MAX_WHITE_BALANCE_SAMPLES);
    assert_eq!(result.sampled_pixels, MAX_WHITE_BALANCE_SAMPLES);
    assert_eq!(
        result.white_balance,
        DisplayWhiteBalance {
            red: 2.0,
            blue: 4.0
        }
    );
}

#[test]
fn clipped_dark_and_missing_blocks_are_rejected_as_whole_rgb_samples() {
    let (descriptor, mut data) = fixture(CfaPattern::Rggb, (0, 0), 32, 32);
    data[0..2].copy_from_slice(&1023u16.to_le_bytes());
    data[4..6].copy_from_slice(&64u16.to_le_bytes());
    data.truncate(data.len() - 16);
    let result = estimate(&descriptor, &data, &request()).unwrap();
    assert!(result.valid_samples[0] < 256);
    assert_eq!(result.valid_samples[1], result.valid_samples[0] * 2);
    assert_eq!(result.valid_samples[2], result.valid_samples[0]);
    assert_eq!(
        result.white_balance,
        DisplayWhiteBalance {
            red: 2.0,
            blue: 4.0
        }
    );
}

#[test]
fn invalid_regions_monochrome_empty_and_degenerate_inputs_do_not_produce_gains() {
    let (descriptor, data) = fixture(CfaPattern::Rggb, (0, 0), 32, 32);
    let mut query = request();
    query.roi = Some(AnalysisRect {
        x: 31,
        y: 0,
        width: 2,
        height: 32,
    });
    assert_eq!(
        estimate(&descriptor, &data, &query).unwrap_err(),
        "white_balance_invalid_roi"
    );
    query = request();
    query.black_point = 1023;
    assert_eq!(
        estimate(&descriptor, &data, &query).unwrap_err(),
        "white_balance_invalid_black_point"
    );
    query = request();
    query.frame = 10;
    assert_eq!(
        estimate(&descriptor, &data, &query).unwrap_err(),
        "white_balance_invalid_frame"
    );
    let (mono, bytes) = fixture(CfaPattern::Mono, (0, 0), 32, 32);
    assert_eq!(
        estimate(&mono, &bytes, &request()).unwrap_err(),
        "white_balance_mono"
    );
    assert_eq!(
        estimate(&descriptor, &vec![0; data.len()], &request()).unwrap_err(),
        "white_balance_insufficient_samples"
    );
}

#[test]
fn cancellation_is_checked_before_work_during_sampling_and_before_result_commit() {
    let (descriptor, data) = fixture(CfaPattern::Qrggb, (0, 0), 256, 256);
    let (layout, _) = calculate_layout(&descriptor, data.len() as u64);
    let calls = Cell::new(0);
    let error = estimate_white_balance(&data, &descriptor, &layout, &request(), || {
        calls.set(calls.get() + 1);
        calls.get() < 3
    })
    .unwrap_err();
    assert_eq!(error, "stale_white_balance");
    assert_eq!(calls.get(), 3);
    assert_eq!(
        estimate_white_balance(&data, &descriptor, &layout, &request(), || false).unwrap_err(),
        "stale_white_balance"
    );
}

#[test]
fn nonfinite_and_out_of_range_manual_or_estimated_gains_are_rejected() {
    for red in [
        f64::NAN,
        f64::INFINITY,
        f64::NEG_INFINITY,
        0.0,
        0.009,
        16.001,
    ] {
        assert_eq!(
            DisplayWhiteBalance { red, blue: 1.0 }
                .validate()
                .unwrap_err(),
            "white_balance_invalid_gain"
        );
    }
    assert!(
        DisplayWhiteBalance {
            red: 0.01,
            blue: 16.0
        }
        .validate()
        .is_ok()
    );
}

#[test]
fn preview_offset_precedes_estimation_and_retains_black_point_semantics() {
    let (d, data) = fixture(CfaPattern::Rggb, (0, 0), 16, 16);
    let mut r = request();
    r.black_point = 0;
    r.preview_offset = -64;
    let result = estimate(&d, &data, &r).unwrap();
    assert_eq!(
        result.white_balance,
        DisplayWhiteBalance {
            red: 2.0,
            blue: 4.0
        }
    );
    assert_eq!(result.preview_offset, -64);
    r.preview_offset = 64;
    assert_eq!(
        estimate(&d, &data, &r).unwrap().white_balance,
        DisplayWhiteBalance {
            red: 1.439,
            blue: 1.843
        }
    );
    r.preview_offset = -64;
    r.black_point = 64;
    assert_eq!(
        estimate(&d, &data, &r).unwrap_err(),
        "white_balance_insufficient_samples"
    );
}

#[test]
fn preview_offset_cannot_make_source_dark_or_clipped_blocks_valid() {
    let (d, mut data) = fixture(CfaPattern::Rggb, (0, 0), 16, 16);
    for y in 0..16 {
        for x in 0..16 {
            if (x + y) % 2 == 1 {
                let i = (y * 16 + x) * 2;
                data[i..i + 2].copy_from_slice(&1023u16.to_le_bytes());
            }
        }
    }
    let mut r = request();
    r.black_point = 0;
    r.preview_offset = -64;
    assert_eq!(
        estimate(&d, &data, &r).unwrap_err(),
        "white_balance_insufficient_samples"
    );
    data.fill(0);
    r.preview_offset = 200;
    assert_eq!(
        estimate(&d, &data, &r).unwrap_err(),
        "white_balance_insufficient_samples"
    );
    let (_, data) = fixture(CfaPattern::Rggb, (0, 0), 16, 16);
    for offset in [-65535, 65535] {
        r.preview_offset = offset;
        assert_eq!(
            estimate(&d, &data, &r).unwrap_err(),
            "white_balance_insufficient_samples"
        );
    }
}
