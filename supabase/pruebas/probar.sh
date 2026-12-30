#!/usr/bin/env bash
# Aplica las migraciones en una base local descartable y corre las pruebas de aislamiento.
# Uso: supabase/pruebas/probar.sh   (necesita un Postgres local y permisos para crear bases)
set -euo pipefail
cd "$(dirname "$0")/.."
BASE="${BASE_DE_PRUEBA:-vacaciones_prueba}"
PSQL="${PSQL:-psql}"

$PSQL -q -d postgres -c "drop database if exists $BASE" -c "create database $BASE"
for archivo in pruebas/00_supabase_local.sql migrations/*.sql pruebas/10_aislamiento.sql; do
  echo "== $archivo"
  $PSQL -q -v ON_ERROR_STOP=1 -d "$BASE" -f "$archivo"
done
echo "Todas las pruebas de la base pasaron."
