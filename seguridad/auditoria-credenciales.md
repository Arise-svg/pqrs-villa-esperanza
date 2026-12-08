# Auditoria de credenciales e historial Git

Fecha: 6 de diciembre de 2026.
Proyecto: PQRS - Alcaldia de Villa Esperanza.
Alcance: auditoria de credenciales y del historial de Git.

## 1. Resultados

| Comprobacion | Resultado |
| --- | --- |
| Commits evaluados | 7 |
| Objetos historicos unicos | 78 |
| Archivos preparados evaluados | 15 |
| Valores privados evaluados | 15 |
| Coincidencias iniciales | 4 |
| Coincidencias con secretos evaluados | 0 |
| Hallazgos informativos de HOST | 4 |

## 2. Proteccion de archivos privados

El archivo .env no aparece en el historial alcanzable
desde las referencias Git consultadas.

El archivo .env esta protegido mediante .gitignore.

Los directorios node_modules de MCP y dashboard
no se encuentran registrados en Git.

Los archivos .env.ejemplo y
dashboard/pruebas/integracion.env son archivos
de configuracion de ejemplo y pruebas.

## 3. Analisis de los hallazgos

Las cuatro coincidencias corresponden al HOST regional
de PostgreSQL encontrado en versiones historicas de
automatizacion/README.md.

La auditoria inicial devolvio codigo de salida 1
porque cualquier coincidencia se consideraba
pendiente de revision.

Una comprobacion complementaria confirmo:

- HOST administrativo regional: true.
- HOST del dashboard regional: true.
- HOST compartido entre conexiones: true.
- Usuarios diferentes: true.
- Contrasenas diferentes: true.

La comprobacion complementaria finalizo con
codigo de salida 0.

El HOST regional compartido no constituye por
si mismo una credencial de autenticacion.

## 4. Conclusion

No se encontraron coincidencias con las contrasenas,
tokens, claves API y cadenas completas de conexion
incluidas entre los valores privados evaluados.

Las cuatro coincidencias se clasificaron como
hallazgos informativos de infraestructura.

No fue necesario modificar las credenciales ni
reescribir el historial de Git por estos hallazgos.

## 5. Limitaciones

La auditoria compara los valores privados actuales
contra los objetos historicos alcanzables y los
archivos preparados para publicacion.

No garantiza la ausencia de secretos antiguos,
objetos Git no alcanzables o informacion sensible
representada visualmente dentro de imagenes.

Las evidencias graficas fueron revisadas y recortadas
antes de su incorporacion al repositorio.

Esta comprobacion no sustituye una auditoria integral
de ciberseguridad.

