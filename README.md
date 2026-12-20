# Barrio Food Reparto

Aplicación móvil compartida para restaurantes y repartidores, conectada al proyecto Supabase de Barrio Food.

## Funciones implementadas
- Inicio de sesión Supabase y asignación automática del rol por perfil autorizado.
- Publicación de servicios por restaurantes con destino, zona, indicaciones, tiempo de preparación y pago sugerido.
- Tablero de oportunidades para repartidores sin revelar el domicilio completo antes de la asignación.
- Propuestas de tiempo y tarifa; el restaurante selecciona una.
- Asignación transaccional mediante RPC para impedir que un servicio se asigne dos veces.
- Presencia con heartbeat, vencimiento por desconexión y cierre de turno.
- Servicios asignados, confirmación de entrega, historial y chat privado por servicio.

## Android
La acción Build Barrio Food Reparto APK compila un APK debug y lo publica como artifact de GitHub Actions. Toma exclusivamente icons/icon-192.png e icons/icon-512.png como fuentes oficiales; el recurso Android se genera desde icon-512 con fondo verde de marca para no añadir un marco blanco externo.

## Supabase
Proyecto ttytqbebxjvafjemetay. Se utiliza la publishable key del cliente; las operaciones sensibles se ejecutan mediante funciones SQL protegidas y RLS.

## Pendiente antes de producción
Las notificaciones push nativas con la aplicación cerrada requieren configurar Firebase Cloud Messaging y registrar la aplicación Android en Firebase. También faltan pruebas reales de roles, propuestas, chat, desconexión y permisos en dispositivos físicos. El APK debug no es todavía una versión de producción firmada.

Build workflow validation: setup-node runs without npm cache so a package lock is not required.
