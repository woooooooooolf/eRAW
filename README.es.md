<p align="center">
  <img src="src/assets/eraw-icon.svg" width="96" alt="Icono de eRAW">
</p>

<h1 align="center">eRAW</h1>

<p align="center">Visor, herramienta de diagnóstico y conversor de imágenes RAW para la puesta en marcha de SoC y sensores de imagen.</p>

<p align="center">
  <a href="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml"><img src="https://github.com/woooooooooolf/eRAW/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-2ea44f?style=flat-square" alt="Licencia"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-0078D4?style=flat-square&amp;logo=windows11&amp;logoColor=white" alt="Windows / Linux">
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square&amp;logo=tauri&amp;logoColor=white" alt="Tauri 2"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README.en.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · Español · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

## Capturas de pantalla

![Ventana principal de eRAW en español](docs/images/readme-main-es.png)

La imagen muestra la compilación de desarrollo actual. La lista y el inicio con varios archivos aún no forman parte de la descarga publicada; consulte sus notas para conocer las funciones entregadas.

## Descarga

Descargue la aplicación para Windows x64 o Ubuntu 24.04 x64 y consulte las notas en [GitHub Releases](https://github.com/woooooooooolf/eRAW/releases/latest).

Se distribuyen un EXE independiente de Windows y DEB/AppImage de Linux, cada uno con su `.sha256`, sin archivo contenedor adicional. Los activos históricos no se modifican. El EXE no tiene firma Authenticode y Windows puede mostrar SmartScreen. Descargue desde Latest Release y verifique cada archivo con su SHA-256 correspondiente.

## Funciones principales

- La lista admite apertura múltiple, añadir por arrastre, ordenación explícita y selección Ctrl/Shift; el doble clic cambia de archivo con parámetros compartidos.
- Se acopla de forma independiente al lado de parámetros, enfrente o bajo la imagen. Ofrece una/varias columnas y anchos ajustables; guarda posición y modo, y descarta las entradas al salir.
- Lee RAW8, RAW9–RAW16 en contenedores de 16 bits y MIPI RAW10/12/14.
- Admite Mono, cuatro patrones Bayer y cuatro patrones Quad CFA.
- Permite configurar el tamaño activo, el desplazamiento de cabecera y el stride y la alineación de filas y fotogramas, con navegación entre varios fotogramas.
- Vistas de intensidad RAW, CFA, Remosaic, Demosaic y canales R/G/B individuales.
- Renderizado jerárquico por mosaicos, LOD y caché de mosaicos en la GPU para imágenes grandes.
- Zoom, desplazamiento, inspección de píxeles, identificación del canal CFA original y lectura de DN.
- Nueve temas de interfaz y siete idiomas que pueden cambiarse durante la ejecución.

## Formatos y visualización

| Categoría | Compatibilidad actual |
| --- | --- |
| Almacenamiento | Unpacked 8, Unpacked 16, MIPI RAW10, MIPI RAW12, MIPI RAW14 |
| Profundidad de bits | RAW8–RAW16; en MIPI la determina el modo de almacenamiento |
| CFA | Mono, RGGB, BGGR, GBRG, GRBG y los cuatro patrones Quad CFA correspondientes |
| Disposición de bytes | Little/Big Endian, bits válidos LSB/MSB, desplazamiento de cabecera y stride/alineación de filas y fotogramas |
| Procesamiento | Reordenación Quad CFA, reconstrucción bilineal del mismo color y Demosaic bilineal |
| Inspección | Navegación entre fotogramas, zoom/desplazamiento, cuadrícula de píxeles, coordenadas, canal CFA y DN |

La visualización tolera, cuando es posible, entradas truncadas o incompletas y muestra diagnósticos explícitos. La exportación aplica una validación estricta para evitar resultados incompletos o ambiguos.

## Exportación y captura

- Convierte y exporta los datos CFA originales, incluidos recorte, eliminación de padding, conversión packed/unpacked y orden de bytes.
- Exporta el fotograma actual como datos Remosaic Bayer o RGB48 Interleaved.
- Guarda la ventana del lienzo o la vista previa completa como PNG, o las copia al portapapeles.

## Línea de comandos y llamadas de IA

Un terminal, script o herramienta de IA puede indicar archivo RAW, dimensiones, formato, profundidad, CFA y vista inicial. Cada llamada abre un visor independiente. Sustituya el nombre del EXE y la ruta de entrada por los archivos distribuidos reales.

Indique varias rutas con parámetros compartidos para crear una lista y abrir el primer archivo. `--check` revisa todos en orden.

```powershell
& '.\eRAW.exe' '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB --mode demosaic
& '.\eRAW.exe' --check '.\first.raw' '.\second.raw' --width 1920 --height 1080 --packing unpacked16 --bit-depth 12 --cfa RGGB
& '.\eRAW.exe' --skill
```

eRAW ofrece Buscar actualizaciones en la esquina inferior izquierda de Acerca de. Solo al pulsar consulta en segundo plano las cabeceras de redirección de GitHub Latest, sin API de GitHub ni análisis de HTML. No consulta al iniciar, abrir RAW o abrir Acerca de. Cerrar el cuadro no detiene la consulta; al reabrir conserva el estado pendiente o final solo durante este proceso. Los tiempos límite evitan bloquear el trabajo con imágenes. El paquete compatible confirmado se abre en el navegador predeterminado cuando el usuario pulsa su enlace.

La reordenación solo es reversible en un dominio completo cerrado bajo la permutación, con muestras legibles, sin recorte ni conversión con pérdida de profundidad; no restaura todos los bytes originales. Algunas dimensiones y fases requieren píxeles externos. La vista y la comprobación CLI siguen disponibles con un aviso del límite de procesamiento y código 0; las exportaciones Remosaic/RGB48 rechazan rangos no admitidos. Elija expresamente un recorte interior o reconstrucción del mismo color; los parámetros no cambian automáticamente. La reconstrucción interpola y requiere muestras de los colores necesarios.

Añada `--check` para comprobar parámetros, acceso al archivo y disposición sin ventana. La ayuda y los resultados siempre están en inglés legible para personas e IA; superar la comprobación no confirma que el dibujo haya terminado.

`--skill` imprime el SKILL.md completo en inglés integrado en el EXE y termina. No instala skills ni cambia ajustes de IA. Los valores CLI iniciales no se guardan automáticamente; las acciones posteriores siguen los ajustes normales de la GUI.

Consulte la [guía CLI](docs/CLI.md) para parámetros y códigos, y el [skill fuente](skill/eraw-viewer/SKILL.md) para el flujo de IA.

## Plataforma y tecnologías

eRAW se dirige actualmente primero a Windows y está construido con Tauri 2:

- Frontend: TypeScript, WebGL2, Canvas 2D y HTML/CSS nativos
- Backend: Rust, mapeo de memoria de solo lectura y Tauri IPC binario
- Dependencia de ejecución: Windows WebView2 Runtime

## Ejecutar desde el código fuente

Se necesitan Node.js, Rust estable (mínimo 1.94), Windows WebView2 y las dependencias del sistema requeridas por Tauri 2.

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## Comprobación, pruebas y compilación

```powershell
npm.cmd run check
npm.cmd run test:frontend
npm.cmd run build
cargo test --manifest-path src-tauri/Cargo.toml
npm.cmd run release
```

`npm.cmd run release` usa Tauri CLI para crear un EXE Release de Windows con los recursos del frontend integrados. No debe sustituirse por un `cargo build --release` aislado, ya que este omite la compilación del frontend y la integración de recursos.

## Documentación técnica

Consulta el [índice de documentación técnica](docs/README.md) para conocer las decisiones de producto, la arquitectura, la semántica RAW, el renderizado, las pruebas y el flujo de desarrollo.

## Alcance actual

- eRAW diagnostica datos sin procesar del sensor; no realiza mejoras fotográficas como reducción de ruido, enfoque, corrección de color o reparación de píxeles defectuosos.
- Demosaic utiliza actualmente un algoritmo bilineal.
- Se admiten la selección de ROI rectangular, la entrada de coordenadas y las estadísticas regionales sobre DN CFA RAW de nivel L0.
- No hay un flujo de procesamiento por lotes de propósito general.

## Mantenimiento y contribuciones

El proyecto prioriza la estabilidad, la corrección de defectos y la integridad de los flujos existentes. Se aceptan defectos reproducibles, mejoras de compatibilidad, documentación y pruebas, y optimizaciones acotadas que mantengan la semántica actual. Las funciones que cambien de forma sustancial la arquitectura, el procesamiento o el comportamiento del usuario normalmente no son prioritarias; primero debe explicarse el alcance del problema y el coste de mantenimiento a largo plazo.

Consulta [CONTRIBUTING.md](CONTRIBUTING.md) para el alcance y el proceso, y [SECURITY.md](SECURITY.md) para informar vulnerabilidades.

## Licencia

eRAW se publica bajo la [GNU General Public License v3.0 or later](LICENSE).

## Compatibilidad con Linux

El primer destino Linux es Ubuntu 24.04 LTS x64 (GNOME), con DEB y AppImage y un `.sha256` para cada archivo. Tras instalar el DEB, use `eraw`; conceda permiso de ejecución al AppImage. Consulte la [guía de Linux](docs/LINUX.md) para compilación, instalación, pruebas WSL/automatizadas y límites de validación del escritorio nativo.
