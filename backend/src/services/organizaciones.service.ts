import { pool } from "../db";

export type Organizacion = {
  slot: string; // 'p1' | 'p2' | 'p3'
  nombre: string;
  color: string | null;
  logo: string | null; // data-URL base64
};

export type OrganizacionUpdate = {
  nombre?: string;
  color?: string | null;
  logo?: string | null;
};

export const organizacionesService = {
  async listar(): Promise<Organizacion[]> {
    const res = await pool.query<Organizacion>(
      `SELECT slot, nombre, color, logo
         FROM presentaciones.organizaciones_politicas
        ORDER BY slot`,
    );
    return res.rows;
  },

  async actualizar(
    slot: string,
    data: OrganizacionUpdate,
  ): Promise<Organizacion | null> {
    // COALESCE: solo sobreescribe los campos provistos (actualización parcial).
    const res = await pool.query<Organizacion>(
      `UPDATE presentaciones.organizaciones_politicas
          SET nombre = COALESCE($2, nombre),
              color  = COALESCE($3, color),
              logo   = COALESCE($4, logo)
        WHERE slot = $1
        RETURNING slot, nombre, color, logo`,
      [slot, data.nombre ?? null, data.color ?? null, data.logo ?? null],
    );
    return res.rows[0] ?? null;
  },
};
