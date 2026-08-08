# FLIPLINE: phone-only APK build

1. Create a GitHub repository (public is simplest for a free setup).
2. Upload all files from this project to the repository root (not the outer ZIP folder).
3. Open the repository's **Actions** tab.
4. Select **Build FLIPLINE APK**.
5. Tap **Run workflow** and run it on `main` (or `master`).
6. Wait for the green check.
7. Open the completed workflow run.
8. Scroll to **Artifacts** and download **FLIPLINE-debug-apk**.
9. Extract the downloaded artifact and install `app-debug.apk` on Android.

Notes:
- This workflow builds a debug APK. It is suitable for testing on your phone.
- The APK contains the web frontend. Multiplayer still requires the FastAPI/MongoDB backend to be reachable from the internet and configured with the correct API URL.
- If the project uses environment variables, add them as GitHub Actions secrets/variables and wire them into the Vite build before releasing.
