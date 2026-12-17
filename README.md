# Himnario Desktop (Offline-First)

Aplicación de escritorio **100% offline-first** para iglesias locales construida con **Tauri v2 (Rust)**, **SQLite (WAL + FTS5)**, **React + TypeScript**, **Tailwind CSS** y **shadcn/ui**.

## Convención de Arquitectura y Nombres

- **Base de datos local (SQLite) en Español**: todas las tablas (`configuracion_iglesia`, `usuarios`, `canciones`, `cancion_diapositivas`, `canciones_fts`, `biblias`, `biblia_versiculos_fts`, `listas_culto`, `preferencias_proyector`, etc.) y sus columnas están definidas en español.
- **Código del sistema en Inglés**: todos los structs, enums, funciones, servicios, comandos Tauri (`src-tauri/src/`), interfaces, stores y componentes (`src/`) están programados en inglés.
- **Feature flag opcional `cloud-sync`**: desactivado por defecto en compilación estándar offline (`cargo build`). Para compilar con soporte de sincronización con `/api/v1/*`: `cargo build --features cloud-sync`.

## Comandos de Desarrollo y Testing

```bash
# Instalar dependencias frontend
npm install

# Verificar tipos TypeScript y tests Vitest
npm run typecheck
npm test

# Ejecutar tests de integración Rust (SQLite, FTS5, Roles, Seguridad, Biblias, Respaldos)
cargo test --manifest-path src-tauri/Cargo.toml

# Ejecutar app de escritorio en modo desarrollo
npm run tauri dev

# Compilar instalador de producción (.dmg / .msi / .exe)
npm run tauri build
```

## Notas para Gatekeeper (macOS) y SmartScreen (Windows)

Si distribuyes instaladores sin firma de certificado Apple Developer / EV Code Signing:
- **macOS**: Clic derecho sobre `Himnario Desktop.app` → **Abrir** → confirmar en el diálogo de Gatekeeper (o `xattr -cr "/Applications/Himnario Desktop.app"`).
- **Windows**: En la alerta de SmartScreen hacer clic en **Más información** → **Ejecutar de todas formas**.
