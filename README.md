# Archivo91 — adaptación Firebase de Clonagram

Archivo91 es una adaptación independiente de la interfaz y de los flujos sociales del proyecto Clonagram. Esta versión utiliza React + Vite, Firebase Authentication, Cloud Firestore y Firebase Hosting.

## Funciones implementadas en esta rama

- Registro, inicio de sesión, cierre de sesión y restablecimiento de contraseña con Firebase Authentication (correo y contraseña).
- Perfiles públicos con nombre visible, biografía y avatar.
- Feed en tiempo real.
- Publicaciones de texto e imágenes comprimidas.
- Me gusta y comentarios en tiempo real.
- Seguimiento y sugerencias de cuentas.
- Historias con imagen, visualizaciones y caducidad lógica a las 24 horas.
- Mensajes privados individuales en tiempo real.
- Notificaciones de me gusta, comentarios, seguidores y mensajes.
- Guardado de publicaciones.
- Diseño adaptable a escritorio y móvil.
- Reglas de seguridad de Firestore.

## Límite de medios y plan Spark

Esta versión no utiliza Cloud Storage for Firebase. A partir del 3 de febrero de 2026, Cloud Storage for Firebase requiere el plan Blaze incluso para el bucket predeterminado. Para cumplir el requisito de permanecer en Spark, las fotos pequeñas se comprimen en el navegador y se almacenan como datos dentro de documentos de Firestore. El tamaño está limitado para respetar el límite de 1 MiB por documento.

No están implementados los Reels de vídeo, llamadas, mensajes con adjuntos ni procesamiento/transcodificación de vídeo. No se utiliza Mux, Supabase, Vercel ni almacenamiento de terceros. Las historias dejan de mostrarse al vencer su marca de tiempo; la eliminación física de documentos antiguos requiere una tarea administrativa o limpieza manual.

## Preparación de Firebase

1. Crea un proyecto Firebase en el plan Spark.
2. En Authentication → Sign-in method, activa Email/Password.
3. Crea una base de datos Cloud Firestore en modo nativo.
4. Registra una aplicación web y copia sus valores de configuración.
5. Copia `.env.example` como `.env.local` y rellena las variables `VITE_FIREBASE_*`.
6. Instala dependencias con `npm install` y ejecuta `npm run dev`.
7. Publica las reglas con `firebase deploy --only firestore:rules`.
8. Para publicar la web, ejecuta `npm run build`, `firebase login`, `firebase use --add` y `firebase deploy`.

No publiques con reglas de Firestore abiertas. Las reglas de esta rama son la base de autorización y deben probarse en Firebase Emulator Suite antes de exponer el sitio a usuarios.

## Cuotas gratuitas

La cuota sin costo de Firestore Standard incluye hasta 1 GiB almacenado, 50.000 lecturas diarias, 20.000 escrituras diarias, 20.000 eliminaciones diarias y 10 GiB de transferencia mensual. Firebase Hosting tiene 10 GB de almacenamiento y 360 MB diarios de transferencia sin costo. Si se superan las cuotas en Spark, las solicitudes pueden dejar de funcionar hasta el siguiente ciclo o hasta que se cambie el plan. Consulta las cuotas actuales en Firebase Console.

## Desarrollo

```bash
npm install
npm run dev
npm run build
```

## Licencia y atribución

Esta adaptación toma como base el proyecto [Clonagram](https://github.com/zivavu/Clonagram), publicado bajo licencia MIT. Se conserva el aviso de copyright y el texto de la licencia original en `LICENSE`. Archivo91 no está afiliado a Instagram ni Meta.
