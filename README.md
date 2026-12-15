# Shooting Range Register — generator kodów QR

Statyczna, responsywna aplikacja SPA przeznaczona do hostowania na GitHub Pages. Formularz tworzy kody QR odczytywane przez istniejący skaner w aplikacji MAUI.

## Projekt w Visual Studio

Aplikacja webowa jest osobnym projektem `ShootingRangeRegister.Web` w głównej solucji. Przy pierwszym uruchomieniu projektu wykonaj w terminalu:

```powershell
Set-Location web
npm ci
```

Następnie uruchom aplikację poleceniem `npm run dev` albo zbuduj projekt `ShootingRangeRegister.Web` w Visual Studio — jego kompilacja uruchamia produkcyjny build Vite.

## Uruchomienie lokalne

Wymagany Node.js 20.19+ lub 22.12+.

```powershell
Set-Location web
npm ci
npm run dev
```

Aplikacja zapisuje wersję roboczą formularza i utworzone kody w `localStorage` przeglądarki. Dane są przypisane do przeglądarki i urządzenia; nie są synchronizowane ani wysyłane na serwer. Usunięcie danych przeglądarki usuwa również te zapisy.

## Instalacja na urządzeniu (PWA)

Aplikację można zainstalować w przeglądarce obsługującej PWA. Wymagane jest bezpieczne połączenie HTTPS — zapewnia je GitHub Pages; lokalnie funkcje PWA działają pod `localhost` lub przez skonfigurowany HTTPS.

- **Android / Chrome:** otwórz stronę i wybierz **Zainstaluj**; aplikację można też dodać z menu przeglądarki.
- **iPhone / iPad:** otwórz stronę w Safari, naciśnij **Jak zainstalować**, a następnie postępuj według instrukcji **Udostępnij → Do ekranu początkowego → Dodaj**.
- Po pierwszym załadowaniu aplikacja i jej pliki są buforowane do użytku offline. Formularz i kody pozostają zapisane lokalnie w tej samej przeglądarce.

## Publikacja na GitHub Pages

1. W repozytorium wybierz **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Wypchnij zmiany do gałęzi `master` lub `main` (albo uruchom workflow ręcznie).
3. Workflow `.github/workflows/deploy-qr-web.yml` zbuduje aplikację i opublikuje `web/dist`.

Konfiguracja Vite używa ścieżek względnych, więc działa zarówno w domenie użytkownika GitHub Pages, jak i w podkatalogu projektu.

## Zgodność QR i ograniczenie bezpieczeństwa

Aktualna aplikacja MAUI zapisuje klucz AES-GCM QR losowo w Secure Storage na danym urządzeniu. Generator hostowany jako statyczna strona nie ma dostępu do tego klucza. Dlatego kody webowe korzystają z wcześniejszego formatu zgodności MAUI: AES-CBC z zerowym wektorem IV i kluczem `0123456789abcdef`, a następnie Base64. Payload zawiera pola uczestnika o nazwach zgodnych z modelem MAUI (`FirstName`, `LastName`, `PermitNumber`, `LeaderPermitNumber`, `ClubName`, `Address`, `UserType`).

To nie jest bezpieczne szyfrowanie ani uwierzytelnienie danych. Kod QR może zostać odczytany przez osobę trzecią. Używaj tej integracji wyłącznie dla zgodności z aktualnym skanerem i nie umieszczaj w kodzie danych poufnych. Mocniejsze rozwiązanie wymaga zmiany MAUI na współdzielony, zarządzany klucz lub podpisywane bilety wydawane przez zaufany serwer.
