# Shooting Range Register — generator kodów QR

Statyczna, responsywna aplikacja SPA przeznaczona do hostowania na GitHub Pages. Formularz tworzy kody QR odczytywane przez istniejący skaner w aplikacji MAUI.

## Uruchomienie lokalne

```powershell
npm ci
npm run dev
```
Wymagany Node.js 20.19+ lub 22.12+.

W trybie deweloperskim (`npm run dev`), jeśli zmienna `VITE_QR_ENCRYPTION_KEY` nie jest ustawiona, aplikacja używa domyślnego klucza fallback (`0123456789abcdef`). Możesz nadpisać go lokalnie w pliku `.env.local` (na wzór `.env.example`).

Dla lokalnego budowania produkcyjnego (`npm run build`) wymagane jest podanie zmiennej środowiskowej `VITE_QR_ENCRYPTION_KEY` (16, 24 lub 32 bajty w UTF-8), np.:

```powershell
$env:VITE_QR_ENCRYPTION_KEY="0123456789abcdef"
npm run build
```

Aplikacja zapisuje wersję roboczą formularza i utworzone kody w `localStorage` przeglądarki. Dane są przypisane do przeglądarki i urządzenia; nie są synchronizowane ani wysyłane na serwer. Usunięcie danych przeglądarki usuwa również te zapisy.

## Instalacja na urządzeniu (PWA)

Aplikację można zainstalować w przeglądarce obsługującej PWA. Wymagane jest bezpieczne połączenie HTTPS — zapewnia je GitHub Pages; lokalnie funkcje PWA działają pod `localhost` lub przez skonfigurowany HTTPS.

- **Android / Chrome:** otwórz stronę i wybierz **Zainstaluj**; aplikację można też dodać z menu przeglądarki.
- **iPhone / iPad:** otwórz stronę w Safari, naciśnij **Jak zainstalować**, a następnie postępuj według instrukcji **Udostępnij → Do ekranu początkowego → Dodaj**.
- Po pierwszym załadowaniu aplikacja i jej pliki są buforowane do użytku offline. Formularz i kody pozostają zapisane lokalnie w tej samej przeglądarce.

## Publikacja na GitHub Pages

1. W repozytorium wybierz **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Opcjonalnie, w **Settings → Secrets and variables → Actions → Variables** dodaj zmienną repozytorium `QR_ENCRYPTION_KEY` (16, 24 lub 32 bajty w UTF-8). Jeśli jej nie ustawisz, workflow użyje klucza zgodności `0123456789abcdef`.
3. Wypchnij zmiany do gałęzi `main` (albo uruchom workflow **Deploy QR web app** ręcznie).
4. Workflow `.github/workflows/deploy-qr-web.yml` przekaże `vars.QR_ENCRYPTION_KEY` albo domyślny klucz zgodności jako `VITE_QR_ENCRYPTION_KEY`, zbuduje aplikację i opublikuje katalog `dist`.

Konfiguracja Vite używa ścieżek względnych, więc działa zarówno w domenie użytkownika GitHub Pages, jak i w podkatalogu projektu.

## Zgodność QR i ograniczenie bezpieczeństwa

Aktualna aplikacja MAUI zapisuje klucz AES-GCM QR losowo w Secure Storage na danym urządzeniu. Generator hostowany jako statyczna strona nie ma dostępu do tego klucza. Dlatego kody webowe korzystają z wcześniejszego formatu zgodności MAUI: AES-CBC z zerowym wektorem IV i kluczem przekazywanym przez zmienną `VITE_QR_ENCRYPTION_KEY` (domyślnie w trybie dev `0123456789abcdef`), a następnie Base64. Payload zawiera pola uczestnika o nazwach zgodnych z modelem MAUI (`FirstName`, `LastName`, `PermitNumber`, `PermitIssuingAuthority`, `LeaderPermitNumber`, `ClubName`, `Address`, `UserType`).

Ponieważ jest to aplikacja w pełni statyczna, wartość `VITE_QR_ENCRYPTION_KEY` jest wbudowywana w wynikowy kod JavaScript w czasie budowania. To nie jest bezpieczne szyfrowanie ani uwierzytelnienie danych. Kod QR może zostać odczytany przez osobę trzecią. Używaj tej integracji wyłącznie dla zgodności z aktualnym skanerem i nie umieszczaj w kodzie danych poufnych. Mocniejsze rozwiązanie wymaga zmiany MAUI na współdzielony, zarządzany klucz lub podpisywane bilety wydawane przez zaufany serwer.
