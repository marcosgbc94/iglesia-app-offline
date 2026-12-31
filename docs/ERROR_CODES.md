# Catálogo de Códigos de Error — Himnario Desktop

Todos los errores mostrados en pantalla pasan por `src/lib/errorFormatter.ts`, que traduce errores técnicos (SQLite, sistema de archivos, red, JSON, permisos) a mensajes claros en español/inglés y asigna un código corto `HD-<ÁREA>-<NNN>` visible en el pie del diálogo de error y registrado en los logs diarios.

## Usuarios y Personas (`HD-USR`)
| Código | Mensaje al usuario | Causa técnica | Solución recomendada |
| :--- | :--- | :--- | :--- |
| `HD-USR-001` | El usuario `@...` ya existe | `ERR_USERNAME_TAKEN` o `UNIQUE constraint failed: usuarios.usuario` | Elegir un nombre de usuario (`@`) distinto. |
| `HD-USR-002` | Este usuario no tiene asignado ese perfil de acceso | `ERR_ROLE_NOT_ASSIGNED` | Asignar el perfil en **Mi Iglesia → Usuarios** antes de seleccionarlo. |
| `HD-USR-003` | La cuenta común Mi Iglesia no permite perfiles adicionales | `ERR_CHURCH_SINGLE_ROLE` | Crear un usuario individual si se requiere perfil de Editor o Administrador. |
| `HD-USR-004` | Esta persona ya tiene un usuario asignado | `ERR_PERSON_ALREADY_HAS_USER` | Editar el usuario existente de esa persona para agregarle más perfiles. |
| `HD-USR-005` | La persona asociada está en la papelera | `ERR_PERSON_IN_TRASH` | Restaurar primero la persona en **Mi Iglesia → Personas** y luego restaurar el usuario. |

## Espacios (`HD-SPC`)
| Código | Mensaje al usuario | Causa técnica | Solución recomendada |
| :--- | :--- | :--- | :--- |
| `HD-SPC-001` | Ya existe un espacio llamado `...` | `ERR_SPACE_NAME_TAKEN` | Usar un nombre único o editar el espacio existente. |

## Autenticación y Permisos (`HD-AUTH`)
| Código | Mensaje al usuario | Causa técnica | Solución recomendada |
| :--- | :--- | :--- | :--- |
| `HD-AUTH-001` | La contraseña ingresada es incorrecta | `Incorrect password` | Reintentar o usar recuperación de contraseña de Administrador con la clave secreta. |
| `HD-AUTH-002` | La cuenta de usuario no existe o está inactiva | `Invalid user account` | Activar o restaurar la cuenta desde **Mi Iglesia → Usuarios**. |
| `HD-AUTH-003` | Esta cuenta requiere contraseña configurada | `This account requires a configured password` | Ingresar la contraseña de la cuenta. |
| `HD-AUTH-004` | No hay una sesión activa | `No active user session` | Volver a iniciar sesión. |
| `HD-AUTH-005` | Requiere permisos de Administrador | `Forbidden` / `Administrator privileges required` | Cambiar al perfil de Administrador o solicitar el cambio a un Administrador. |
| `HD-AUTH-006` | Requiere permisos de Editor o Administrador | `Editor or Administrator privileges required` | Iniciar sesión con perfil de Editor o Administrador. |
| `HD-AUTH-007` | No se encontró el usuario solicitado | `User not found` | Refrescar el listado de usuarios. |

## Base de Datos SQLite (`HD-DB`)
| Código | Mensaje al usuario | Causa técnica | Solución recomendada |
| :--- | :--- | :--- | :--- |
| `HD-DB-001` | Ya existe un registro con esos mismos datos | `UNIQUE constraint failed` | Revisar que el registro no esté duplicado. |
| `HD-DB-002` | Hay otros registros vinculados a este elemento | `FOREIGN KEY constraint failed` | Verificar vínculos antes de modificar o eliminar. |
| `HD-DB-003` | Uno de los valores ingresados no es válido | `CHECK constraint failed` | Revisar campos obligatorios y opciones seleccionadas. |
| `HD-DB-004` | Falta completar un campo obligatorio | `NOT NULL constraint failed` | Completar todos los campos marcados con `*`. |
| `HD-DB-005` | La base de datos está ocupada | `SQLITE_BUSY` / `database is locked` | Esperar un segundo y reintentar; evitar abrir el archivo `.sqlite` en otra app. |
| `HD-DB-006` | La base de datos requiere actualizarse | `no such column` / `no such table` / `SQLITE_CORRUPT` | Reiniciar la app para aplicar migraciones; si persiste, ejecutar **Verificar integridad** en Respaldos. |

## Archivos, Seguridad, Red y Formato (`HD-FS`, `HD-SEC`, `HD-NET`, `HD-FMT`)
| Código | Mensaje al usuario | Causa técnica | Solución recomendada |
| :--- | :--- | :--- | :--- |
| `HD-FS-001` | No se encontró el archivo o carpeta | `os error 2` / `ENOENT` | Comprobar que el archivo no fue movido o renombrado. |
| `HD-FS-002` | Archivo en uso o sin permisos | `os error 5` / `os error 32` / `EACCES` | Cerrar el archivo en otros programas (ej. visor PDF/Excel) y reintentar. |
| `HD-SEC-001` | Operación bloqueada por seguridad | `path traversal` / `unsafe path` | Elegir un archivo válido dentro de una carpeta local permitida. |
| `HD-NET-001` | No se pudo conectar al servicio | `failed to fetch` / `timed out` / `ECONNREFUSED` | Verificar conexión a internet o Wi-Fi local (para búsqueda de letras web o control remoto). |
| `HD-FMT-001` | Archivo dañado o formato no compatible | `invalid zip` / `JSON.parse` / `EOF while parsing` | Verificar que el respaldo `.zip` o Biblia `.json` esté completo y sin corrupción. |

## Validación y Genéricos (`HD-VAL`, `HD-NF`, `HD-GEN`)
| Código | Mensaje al usuario | Causa técnica | Solución recomendada |
| :--- | :--- | :--- | :--- |
| `HD-VAL-001`..`003` | Mensaje de validación específico del formulario | `Validation error:` | Corregir el dato indicado en el mensaje. |
| `HD-NF-001` | Recurso no encontrado | `Not found:` | Actualizar la vista; el elemento pudo haberse movido a la papelera. |
| `HD-GEN-001` | Error inesperado o mensaje no catalogado | Otro error | Revisar **Respaldos y Migración → Registros del Sistema (Logs)** buscando `[HD-GEN-001]`. |
