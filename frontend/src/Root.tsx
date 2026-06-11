import { Routes, Route, Navigate } from "react-router";
import GuiaEstrategica from "./GuiaEstrategica";

/**
 * Visor "Guía Estratégica de Campaña": una sola vista de mapa en `/`.
 * Cualquier otra ruta redirige a `/`.
 */
export default function Root() {
  return (
    <Routes>
      <Route path="/" element={<GuiaEstrategica />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
