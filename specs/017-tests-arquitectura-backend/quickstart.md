# Quickstart: Tests de arquitectura del backend

## Prerrequisitos

- Node.js `22.11.x` y npm.
- Dependencias del backend instaladas con `npm ci`.

No se necesita levantar la API, PostgreSQL ni servicios externos.

## Ejecutar la suite de arquitectura

Desde `backend/`:

```powershell
npm run test:architecture
```

## Resultado esperado

- La suite termina con código cero si las dependencias cumplen las reglas y las excepciones exactas siguen presentes.
- Si aparece una dependencia prohibida nueva, el fallo incluye el identificador de la regla y las rutas relativas de origen y destino.
- Los tests unitarios y e2e existentes se ejecutan con sus comandos actuales, separados de esta suite.

## Validación local

El 28 de noviembre de 2026, `npm run test:architecture` terminó correctamente: 2 suites y 9 tests aprobados.
