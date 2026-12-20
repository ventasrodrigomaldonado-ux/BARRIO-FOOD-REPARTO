# Barrio Food Reparto

Aplicación móvil compartida para restaurantes y repartidores, conectada al proyecto Supabase de Barrio Food.

## Funciones implementadas
- Inicio de sesión Supabase y asignación automática del rol por perfil autorizado.
- Publicación de servicios por restaurantes con destino, zona, indicaciones, tiempo de preparación y pago sugerido.
- Tablero de oportunidades para repartidores sin revelar el domicilio completo antes de la asignación.
- Propuestas de tiempo y tarifa; el restaurante selecciona una.
- Asignación transaccional mediante RPC: un servicio no puede asignarse dos veces.
- Presencia del repartidor con heartbeat, vencimiento por desconexión y cierre de turno.
- Servicios asignados, confirmación de entrega, historial y chat privado por servicio.

## Android
La acción Build Barrio Food Reparto APK compila un APK debug y lo publica como artifact de GitHub Actions. El flujo toma exclusivamente icons/icon-192.png e icons/icon-512.png como fuentes oficiales; los recursos Android derivados usan fondo verde de marca, sin añadir un marco blanco.

## Supabase
Proyecto: ttytqbebxjvafjemetay. Se utiliza la publishable key del cliente; las operaciones sensibles se ejecutan mediante funciones SQL protegidas y RLS.

## Pendiente antes de producción
Las notificaciones push nativas con la app cerrada requieren terminar la configuración de Firebase Cloud Messaging y registrar las credenciales de la aplicación Android. También deben completarse las pruebas reales de roles, propuestas, chat, pérdida de red y permisos en dispositivos físicos. El APK debug no equivale a una publicación de producción firmada.
