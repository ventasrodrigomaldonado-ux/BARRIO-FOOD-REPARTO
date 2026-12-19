# Barrio Food Reparto

Módulo web de servicios de entrega integrado al ecosistema Barrio Food.

**No es una aplicación independiente, no tiene APK y no incluye un panel administrativo separado.**

## Integración acordada

- **Barrio Food:** acceso para restaurantes y repartidores.
- **Barrio Food Admin:** módulo Control de Repartos para supervisión, asignación de accesos y auditoría.
- **Supabase de Barrio Food:** identidad, restaurantes, sucursales, repartidores, servicios y bitácora compartidos.

## Funciones previstas

### Restaurante
- Publicar un servicio con destino, zona, detalles y pago ofrecido.
- Consultar solicitudes y estado de cada servicio.
- Cancelar solicitudes que aún no han sido asignadas.

### Repartidor
- Activar o pausar disponibilidad.
- Consultar servicios disponibles.
- Aceptar un servicio mediante operación atómica.
- Confirmar la entrega.

### Administración
- Supervisar servicios, estados y pagos ofrecidos.
- Consultar bitácora de cambios y responsables.
- Vincular cuentas de usuario con restaurantes y sucursales.
- Administrar perfiles de repartidores.

## Reglas de seguridad

- Aislamiento por restaurante y sucursal mediante RLS.
- Un servicio solo puede ser aceptado por un repartidor.
- Los cambios de estado se registran con responsable y fecha.
- No se exponen claves privadas ni credenciales de servicio en el navegador.
- La autorización se basa en usuarios autenticados y relaciones explícitas.

## Estado

La estructura inicial del módulo se conserva en este repositorio como referencia de desarrollo. La integración funcional se realiza directamente en los repositorios de Barrio Food y Barrio Food Admin y en el proyecto Supabase compartido.

## Desarrollo local

```bash
npm install
npm run dev
npm run build
```

Este repositorio no genera ni distribuye una APK.
