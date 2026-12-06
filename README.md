# Archivo91 — Clonagram adaptado a Firebase

Adaptación inicial de la interfaz y de los flujos sociales de Clonagram para ejecutarse como SPA estática en Firebase Hosting y utilizar Firebase Authentication + Cloud Firestore.

## Primera fase

Implementado:
- Registro e inicio de sesión con correo y contraseña.
- Perfil público con edición de nombre visible y presentación.
- Feed en tiempo real.
- Publicaciones de texto.
- Me gusta.
- Comentarios.
- Seguimiento de usuarios.
- Reglas iniciales de seguridad de Firestore.

Todavía no implementado:
- Subida y almacenamiento de fotografías o vídeos.
- Historias, archivo de historias y destacados.
- Reels y procesamiento/transcodificación de vídeos.
- Mensajes directos y llamadas.
- Notificaciones, búsqueda avanzada y otras funciones de Clonagram.

Esta fase no utiliza servicios externos para almacenar archivos. Cloud Storage for Firebase requiere que el proyecto esté en Blaze; por eso esta versión Spark no incluye cargas multimedia. No se han configurado servicios de pago.

## Configuración

1. Crea un proyecto Firebase en el plan Spark.
2. En Authentication, habilita el proveedor Email/Password.
3. Crea Cloud Firestore en modo nativo.
4. Copia `.env.example` a `.env.local` y completa los valores de tu app web Firebase.
5. Ejecuta `npm install` y `npm run dev`.
6. Publica las reglas con `firebase deploy --only firestore:rules`.
7. Para publicar la web, ejecuta `npm run build`, `firebase login`, `firebase use --add` y `firebase deploy`.

No pegues claves privadas ni credenciales de administrador en el frontend. Las reglas de Firestore son imprescindibles: no publiques la aplicación con reglas abiertas.

## Cuotas

Cloud Firestore Standard tiene un nivel gratuito con 1 GiB almacenado, 50.000 lecturas por día y 20.000 escrituras por día. Firebase Hosting incluye cuotas gratuitas de almacenamiento y transferencia. Los límites pueden cambiar: comprueba el panel de Firebase antes de publicar.

## Licencia y atribución

Esta adaptación parte del proyecto [Clonagram](https://github.com/zivavu/Clonagram), publicado bajo la licencia MIT. Se conserva el aviso de copyright y el texto de la licencia original en `LICENSE`. Archivo91 no está afiliado con Instagram ni Meta.
