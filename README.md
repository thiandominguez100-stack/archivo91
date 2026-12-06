# Archivo91 — Clonagram adaptado a Firebase

Adaptación inicial de la interfaz y del flujo social de Clonagram para ejecutarse como SPA estática en Firebase Hosting y utilizar Firebase Authentication + Cloud Firestore.

## Estado de esta primera fase

Implementado en el cliente:
- Registro e inicio de sesión con correo y contraseña.
- Creación y edición básica de perfil.
- Feed en tiempo real.
- Publicaciones de texto.
- Me gusta.
- Comentarios.
- Reglas iniciales de seguridad de Firestore.

No se incluyen subidas de fotos/vídeos, Stories ni Reels persistentes en esta fase. Cloud Storage for Firebase requiere el plan Blaze para poder utilizar buckets; esta adaptación se mantiene en Spark y no usa proveedores externos para almacenar archivos.

## Requisitos

- Node.js 20 o superior.
- Un proyecto Firebase en el plan Spark.
- Authentication habilitado con Email/Password.
- Cloud Firestore creado en modo nativo.
- Firebase CLI para desplegar Hosting.

## Configuración

1. Copia `.env.example` a `.env.local`.
2. Completa los valores de la aplicación web Firebase desde Firebase Console → Configuración del proyecto → Tus apps.
3. Instala dependencias con `npm install`.
4. Ejecuta `npm run dev`.
5. Para desplegar, ejecuta `npm run build`, `firebase login`, `firebase use --add` y `firebase deploy`.

Publica las reglas de `firestore.rules` con `firebase deploy --only firestore:rules`.

## Cuotas del plan gratuito

Spark tiene límites de uso. Firestore Standard ofrece 1 GiB almacenado, 50.000 lecturas/día y 20.000 escrituras/día. Firebase Hosting incluye una cuota sin costo de almacenamiento y transferencia; revisa la consola antes de publicar a usuarios.

## Licencia y atribución

La estructura visual y parte de la inspiración de componentes parten de [Clonagram](https://github.com/zivavu/Clonagram), publicado bajo licencia MIT. Se conserva el aviso de copyright y la licencia del proyecto original en `LICENSE`. Esta adaptación no está afiliada con Instagram ni Meta.
