# Barrio Food Reparto

Aplicación independiente para coordinar servicios de entrega entre restaurantes y repartidores.

## Tecnología

- Vite
- JavaScript ES modules
- Supabase (integración pendiente de definir y asegurar)
- Capacitor 8 para Android

## Espacios funcionales

### Restaurante
- Publicar un servicio de entrega.
- Consultar servicios publicados y su estado.
- Identificar al repartidor que aceptó.
- Consultar entregas finalizadas.

### Repartidor
- Consultar servicios disponibles.
- Aceptar un servicio.
- Consultar servicios asignados.
- Marcar una entrega como finalizada.

## Reglas de operación

- Un servicio solo puede ser aceptado por un repartidor.
- La aceptación deberá resolverse mediante una operación atómica en PostgreSQL.
- Cada restaurante solo podrá consultar y administrar sus propios servicios.
- Los repartidores solo podrán consultar servicios disponibles y los que tengan asignados.
- Los cambios de estado deberán quedar registrados.

## Estado de construcción

La estructura inicial y la interfaz de navegación se preparan antes de conectar Supabase. No se incluyen credenciales ni se modifica ningún proyecto o base de datos existente.

## Variables de entorno

Copia `.env.example` como `.env.local` y completa las variables únicamente cuando se haya definido la configuración segura de Supabase.

## Comandos

```bash
npm install
npm run dev
npm run build
```

## Android

Capacitor está configurado con el identificador `mx.barriodigital.barriofoodreparto` y directorio web `dist`. La plataforma Android se agregará cuando la aplicación web y su integración estén listas.
