# Cartografía Electoral · SJL

Geovisor de análisis electoral para San Juan de Lurigancho. Drill-down jerárquico Comuna → Subsector con visualización de intención de voto del Partido Democrático Somos Perú, heatmaps KDE y datos por lote.

Identidad visual: **Goberna**.

## Stack

- **Frontend**: Vite + React 19 + TypeScript + Leaflet
- **Backend**: Bun + Fastify + `pg`
- **Datos**: PostgreSQL/PostGIS remoto (`goberna_web_dev`)

## Desarrollo local

### Requisitos

- [Bun](https://bun.sh/) ≥ 1.3
- Acceso a la BD `goberna_web_dev`

### Backend

```bash
cd backend
cp .env.example .env   # editar DATABASE_URL
bun install
bun run index.ts
```

Sirve en `http://localhost:3000`.

### Frontend

```bash
cd frontend
bun install
bun run dev
```

Sirve en `http://localhost:5173`.

## Estructura

```
geovisor/
├── backend/
│   ├── index.ts
│   ├── .env                # secretos (no commit)
│   └── src/
│       ├── controllers/
│       ├── routes/
│       ├── services/
│       └── db.ts
└── frontend/
    ├── index.html
    ├── public/             # assets estáticos (favicons, logos)
    └── src/
        ├── App.tsx
        └── App.css
```

## API

| Endpoint                     | Método | Descripción                                |
| ---------------------------- | ------ | ------------------------------------------ |
| `GET /capas`                 | GET    | Lista de capas registradas                 |
| `GET /capas/:id`             | GET    | Metadatos de una capa                      |
| `GET /capas/:id/geojson`     | GET    | FeatureCollection de la capa               |
| `GET /raster/png/<cat>.png`  | GET    | PNG pre-renderizado por categoría de voto  |

## Especificaciones

El comportamiento del sistema está documentado bajo el flujo [OpenSpec](https://openspec.dev/) en `../openspec/specs/`.
