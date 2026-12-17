# Mobility Planner

Aplikacja na iPhone'a do planowania ćwiczeń mobilnościowych, wzmacniających i rozciągania.
React Native + Expo SDK 58, dane lokalnie w SQLite.

## Uruchomienie w Expo Go

1. Zainstaluj Node.js (wersja LTS) na komputerze i Expo Go z App Store na iPhonie.
2. W folderze projektu:

   ```
   npm install
   npx expo start
   ```

3. Zeskanuj kod QR aparatem iPhone'a. Telefon i komputer muszą być w tej samej sieci Wi-Fi.
   Jeśli połączenie nie działa (np. sieć uczelniana), użyj `npx expo start --tunnel`.

## Wersja webowa (PWA) w folderze docs/

Samodzielna wersja w HTML/JS, bez budowania i bez AltStore. Dane w IndexedDB na urządzeniu.

1. GitHub > Settings > Pages > Source: Deploy from a branch, gałąź `main`, folder `/docs`.
2. Adres: `https://<login>.github.io/mobility-planner/`.
3. Na iPhonie otwórz go w Safari > Udostępnij > Do ekranu początkowego.
4. Kopię .zip z wersji na AltStore przywrócisz w Ustawienia > Przywróć z pliku (ten sam format).

Po każdej zmianie w `docs/` podnieś wersję `CACHE` w `docs/sw.js` (np. `mobility-planner-v2`),
inaczej telefon dalej pokaże starą wersję z pamięci.

## Struktura

- `src/app/` - ekrany (Expo Router): zakładki Ćwiczenia i Plany, formularz ćwiczenia
- `src/lib/db.ts` - baza SQLite i migracje
- `src/lib/media.ts` - wybór GIF-a lub wideo i zapis w pamięci aplikacji
- `src/lib/theme.ts` - kolory i etykiety
- `src/components/MediaView.tsx` - wyświetlanie GIF-a lub zapętlonego wideo

## Etapy

1. Baza ćwiczeń z GIF-em lub wideo (gotowe)
2. Edytor planów (gotowe)
3. Tryb treningu (gotowe)
4. Eksport i import bazy (gotowe)
5. Build IPA przez GitHub Actions i instalacja przez AltStore (gotowe)

## Build IPA i instalacja przez AltStore Classic

1. GitHub > zakładka Actions > Build iOS (IPA) > Run workflow. Build trwa ok. 15-25 min.
2. Gotowy plik jest w zakładce Releases (build-N) jako MobilityPlanner.ipa.
3. Na iPhonie otwórz stronę Release w Safari, pobierz MobilityPlanner.ipa (trafi do Plików > Pobrane).
4. AltServer uruchomiony na komputerze, telefon w tej samej sieci Wi-Fi.
5. AltStore Classic > My Apps > + > wybierz MobilityPlanner.ipa.
6. Co 7 dni: AltStore Classic > My Apps > Refresh All (z AltServerem w tej samej sieci).

Nowa wersja: uruchom workflow ponownie i zainstaluj nowe IPA tak samo. Dane zostają.
