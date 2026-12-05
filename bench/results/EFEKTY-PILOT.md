# Pilotaż efektów (5.12.2026)

Specyfikacja: `compiler/SPEC-efekty.md`. Haiku 5.5 dostał w trybie ręcznym (subagenci) zadania 21–30 w Klar: pliki, zegar, losowanie, czekanie i wypisywanie. 1 próba, do 5 rund. Efekty deklaruje się przez `uses`, a test podstawia katalog roboczy, zegar i losowanie do runtime. Wyniki: `2026-12-05T13-42-23-manual-klar-eff-haiku.jsonl`, rozwiązania: `manual-solutions/2*-klar-r*.klar`, `30-*-klar-r1.klar`.

## Wynik

| Zadanie | Rundy | Ukryte testy | Co poszło nie tak w 1. rundzie |
| --- | --- | --- | --- |
| 21 log-summary (pliki) | 2 | 6/6 | 4× wywołanie własnej funkcji z 2 argumentami bez nazw (`E-CALL-01`) |
| 22 rate-limit (zegar) | 1 | 9/9 | – |
| 23 ttl-cache (zegar, dowolny JSON) | 1 | 9/9 | – |
| 24 sync-dirs (pliki) | 1 | 8/8 | – |
| 25 sample (losowanie) | 1 | 10/10 | – |
| 26 retry (czekanie) | 1 | 14/14 | – |
| 27 csv-import (pliki) | 2 | 11/11 | 20× nazwany pojedynczy argument, np. `List.len(list: xs)` (`E-CALL-05`) |
| 28 raffle (losowanie) | 1 | 13/13 | – |
| 29 sessions (pliki, JSON, zegar) | 1 | 12/12 | – |
| 30 dice-game (losowanie, wypisywanie) | 1 | 10/10 | – |
| **razem** | **śr. 1,2** | **102/102 (100%)** | |

Porównanie z Haiku w Pythonie i TS (KALIBRACJA.md; tylko zadania 22, 24, 25, 27 i 30 mają taki przebieg): Python i TS rozwiązały wszystkie 5 w 1. rundzie. Klar rozwiązał w 1. rundzie 4 z 5, a zadanie 27 w 2. rundzie.

| | Python | TypeScript | Klar |
| --- | --- | --- | --- |
| Prompt (śr., tokeny, szac.) | 4 581 | 4 686 | 6 015 (+30%) |
| Kod odpowiedzi w 22/24/25/27/30 (tokeny, szac.) | 4 767 | 5 015 | 4 244 |

## Co pokazuje pomiar

- **Efekty nie sprawiły kłopotu.** W żadnej rundzie nie było błędu efektu (`E-EFFECT-*`) ani naruszenia uprawnień w działaniu. Haiku deklarował `uses` dokładnie. Funkcje pomocnicze dostawały węższe efekty niż funkcja główna, np. `readInput` ma tylko `Fs.read("input.csv")`. Nikt nie poszedł na skróty z `Fs.read("./")`.
- **Brak `while` też nie przeszkodził.** W grze w kości (30), która nie ma z góry znanej długości, Haiku sam użył rekurencji, tak jak podpowiada §5 specyfikacji.
- **Jedynym kosztem znowu okazała się reguła wywołań.** Obie dodatkowe rundy wynikają z niej: raz brak nazw przy 2 argumentach, raz nazwy przy 1 argumencie. Razem z pierwszym pilotażem (3 z 10 rozwiązań łamało regułę pojedynczego argumentu) to wyraźny wzór. Spis biblioteki w §11 zapisuje funkcje jako `len(list)` i `get(list, index)`, co prawdopodobnie zachęca do pisania `List.len(list: xs)`.
- **Prompt Klar jest o 30% dłuższy,** bo do specyfikacji doszły efekty, `Json` i dopisek benchmarku. Kod wychodzi za to nieco krótszy niż w Pythonie i TS.

## Luki w języku, które wyszły przy okazji

- `\r` nie był dozwolonym znakiem w tekście, a zadania 21 i 27 każą go usuwać. Kompilator wyłapał to przy moich rozwiązaniach wzorcowych, zanim zobaczył to model. Dopisane do §1.
- Brak `Str.endsWith`: dwa rozwiązania pisały własną funkcję. Brak „element listy albo wartość domyślna”: dwa rozwiązania pisały `strAt` (`List.get` + `Option.unwrapOr`). Brak „ustaw element listy”: w zadaniu 25 trzeba obejść to mapą.
- Zadanie 23 („dowolna wartość JSON”, operacje z różnymi polami) wymagało konwersji na granicy według zadeklarowanych typów. Bez tego Klar nie obsłużyłby wejścia, które ma różne pola w różnych operacjach.
- Znana dziura z `SPEC-efekty.md`: typ funkcji nie niesie efektów, więc lambdę z efektem da się przekazać do funkcji czystej. W tym pomiarze nikt na to nie trafił.

## Wniosek

Najbardziej charakterystyczny pomysł Klar, efekty w sygnaturze sprawdzane przez kompilator, jest dla modelu łatwy: zero pomyłek na 10 zadaniach, w tym pliki z uprawnieniami do konkretnych ścieżek. Główny koszt Klar we wszystkich pomiarach to reguła wywołań. Następny krok do decyzji: złagodzić regułę pojedynczego argumentu (nazwa dozwolona albo wymagana) albo zmienić zapis biblioteki w §11, tak żeby nie podsuwał nazw.

Ograniczenia: 1 próba; porównanie z Py/TS tylko na 5 zadaniach i z przebiegu sprzed tygodnia (inna treść zadania 24); tokeny to szacunek (znaki / 3).
