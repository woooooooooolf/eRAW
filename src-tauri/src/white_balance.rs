use crate::analysis::{AnalysisRect, validated_roi};
use crate::raw::{
    CfaPattern, CfaSite, DisplayWhiteBalance, PreviewOffset, RawDescriptor, RawLayout, cfa_period,
    cfa_site_with_phase, read_pixel,
};
use serde::{Deserialize, Serialize};

pub const MAX_WHITE_BALANCE_SAMPLES: u64 = 1_048_576;
const MIN_VALID_BLOCKS: u64 = 4;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WhiteBalanceRequest {
    pub generation: u64,
    pub white_balance_revision: u64,
    pub frame: u64,
    pub black_point: u16,
    pub roi: Option<AnalysisRect>,
    #[serde(default)]
    pub preview_offset: i32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WhiteBalanceResult {
    pub generation: u64,
    pub white_balance_revision: u64,
    pub frame: u64,
    pub roi: AnalysisRect,
    pub white_balance: DisplayWhiteBalance,
    pub sampled_pixels: u64,
    pub valid_samples: [u64; 3],
    pub preview_offset: i32,
}

/// Estimate display gains from unbalanced L0 CFA samples, never rendered pixels.
/// Whole CFA periods are selected evenly across the requested region. Rejecting
/// incomplete, near-black or clipped blocks keeps RGB samples spatially matched.
pub fn estimate_white_balance(
    data: &[u8],
    descriptor: &RawDescriptor,
    layout: &RawLayout,
    request: &WhiteBalanceRequest,
    should_continue: impl Fn() -> bool,
) -> Result<WhiteBalanceResult, String> {
    if descriptor.cfa == CfaPattern::Mono {
        return Err("white_balance_mono".into());
    }
    if request.frame >= layout.frame_count {
        return Err("white_balance_invalid_frame".into());
    }
    let offset = PreviewOffset::new(request.preview_offset, descriptor.bit_depth)?;
    let full_scale = (1u32 << descriptor.bit_depth.min(16)) - 1;
    if u32::from(request.black_point) >= full_scale {
        return Err("white_balance_invalid_black_point".into());
    }
    let roi = validated_roi(descriptor, request.roi)
        .map_err(|_| "white_balance_invalid_roi".to_owned())?;
    let period = cfa_period(descriptor.cfa);
    let columns = roi.width / period;
    let rows = roi.height / period;
    let blocks = u64::from(columns) * u64::from(rows);
    let block_pixels = u64::from(period) * u64::from(period);
    let selected = blocks.min(MAX_WHITE_BALANCE_SAMPLES / block_pixels);
    let dark_limit = u32::from(request.black_point)
        + ((full_scale - u32::from(request.black_point)) / 1024).max(1);
    let source_dark_limit = (full_scale / 1024).max(1);
    let clip_limit = full_scale.saturating_sub((full_scale / 1024).max(1));
    let mut sums = [0.0; 3];
    let mut counts = [0u64; 3];
    let mut accepted = 0;
    for index in 0..selected {
        if index % 256 == 0 && !should_continue() {
            return Err("stale_white_balance".into());
        }
        let block = (((2 * u128::from(index) + 1) * u128::from(blocks))
            / (2 * u128::from(selected))) as u64;
        let x0 = roi.x + (block % u64::from(columns)) as u32 * period;
        let y0 = roi.y + (block / u64::from(columns)) as u32 * period;
        let mut block_sums = [0.0; 3];
        let mut block_counts = [0u64; 3];
        let mut valid = true;
        for dy in 0..period {
            for dx in 0..period {
                let x = x0 + dx;
                let y = y0 + dy;
                let Some(value) = read_pixel(data, descriptor, layout, request.frame, x, y) else {
                    valid = false;
                    continue;
                };
                // Source clipping stays invalid even if a negative shift lowers DN.
                // Also reject new clipping/near-black signals caused by the shift.
                let source_value = value;
                let value = offset.apply(value);
                if u32::from(source_value) <= source_dark_limit
                    || u32::from(source_value) >= clip_limit
                    || u32::from(value) <= dark_limit
                    || u32::from(value) >= clip_limit
                {
                    valid = false;
                    continue;
                }
                let channel = match cfa_site_with_phase(
                    descriptor.cfa,
                    descriptor.cfa_phase_x,
                    descriptor.cfa_phase_y,
                    x,
                    y,
                ) {
                    CfaSite::Red => 0,
                    CfaSite::GreenRed | CfaSite::GreenBlue => 1,
                    CfaSite::Blue => 2,
                    CfaSite::Mono => unreachable!("MONO was rejected above"),
                };
                block_sums[channel] += f64::from(value) - f64::from(request.black_point);
                block_counts[channel] += 1;
            }
        }
        if valid {
            accepted += 1;
            for channel in 0..3 {
                sums[channel] += block_sums[channel];
                counts[channel] += block_counts[channel];
            }
        }
    }
    if !should_continue() {
        return Err("stale_white_balance".into());
    }
    if accepted < MIN_VALID_BLOCKS || counts.contains(&0) || sums.iter().any(|sum| *sum <= 0.0) {
        return Err("white_balance_insufficient_samples".into());
    }
    let means = std::array::from_fn::<_, 3, _>(|channel| sums[channel] / counts[channel] as f64);
    let round = |gain: f64| (gain * 1000.0).round() / 1000.0;
    let white_balance = DisplayWhiteBalance {
        red: round(means[1] / means[0]),
        blue: round(means[1] / means[2]),
    }
    .validate()?;
    Ok(WhiteBalanceResult {
        preview_offset: request.preview_offset,
        generation: request.generation,
        white_balance_revision: request.white_balance_revision,
        frame: request.frame,
        roi,
        white_balance,
        sampled_pixels: selected * block_pixels,
        valid_samples: counts,
    })
}

#[cfg(test)]
mod tests;
