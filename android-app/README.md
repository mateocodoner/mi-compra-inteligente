# App de Android (Google Play)

La app es la misma web (`index.html`) envuelta con Capacitor. Se compila en GitHub Actions
(`.github/workflows/android.yml`), no hace falta tener Android Studio.

- `capacitor.config.json`: nombre e identificador (`com.mateocodoner.micompra`, no se puede cambiar una vez publicada).
- Cada ejecución del workflow genera: un **APK** de prueba (instalable en cualquier móvil Android) y,
  si están los secretos `ANDROID_KEYSTORE_B64` y `ANDROID_KEYSTORE_PASSWORD`, el **AAB firmado** que se sube a Google Play.
- La clave de subida (`subida.jks`) NO está en el repositorio. Guárdala en un sitio seguro: si la pierdes hay que pedir a Google que la restablezca.
