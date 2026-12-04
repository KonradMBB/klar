# Zadania 11–30: specyfikacja do akceptacji

Cel: zadania na tyle trudne, żeby model się mylił, bo przy 100% w pierwszej rundzie benchmark niczego nie mierzy. Obie grupy z planu robimy naraz: 10 średnich (kilka plików) i 10 z efektami (pliki, czas, losowość).

## 1. Zmiany w benchmarku

1. **Odpowiedź z kilku plików.** Model oddaje kilka bloków kodu. Pierwsza linia każdego bloku to `# file: nazwa.py` albo `// file: nazwa.ts`. Zadanie podaje wymagane nazwy plików i mówi, które funkcje są publiczne i w którym pliku. Benchmark zapisuje pliki do jednego katalogu, sprawdza wszystkie (tsc / py_compile) i woła funkcje z podanych modułów. Importy: w Pythonie `from ledger import ...`, w TS `import { ... } from "./ledger.js"`. To typowa pułapka TS i zostaje opisana w części wspólnej promptu.
2. **Kilka funkcji w jednym zadaniu.** Każdy przypadek testowy mówi, którą funkcję woła (`"fn": "parse"`). Stare zadania 01–10 działają bez zmian.
3. **Efekty przez parametry.** Zwykły Python i TS nie dają się testować, gdy kod sam woła `time.time()` czy `random`. Dlatego efekty przychodzą jako parametry funkcji, a benchmark podstawia atrapy:
   - `clock()`: kolejne wartości czasu z listy w teście;
   - `rng(lo, hi)`: kolejne liczby z listy w teście (zadanie podaje dokładny algorytm, więc wynik jest jednoznaczny; liczba spoza zakresu albo nadmiarowe wywołanie to błąd);
   - `sleep(ms)` i `print(text)`: benchmark zapisuje wywołania i porównuje je z oczekiwanymi;
   - pliki: prawdziwe pliki w tymczasowym katalogu `root`. Test przygotowuje pliki wejściowe i porównuje pliki wynikowe.
   Ten sam mechanizm dostanie Klar w etapie 4, przez swoje `uses`.
4. Wszystko inne bez zmian: ten sam limit 5 rund, ta sama tabela, tryb API i tryb ręczny (subagenci).

**Gotowe, gdy:** `npm run bench` pokazuje 30 zadań i wszystkie wzorcowe rozwiązania (Python i TS) przechodzą 100% testów, a stare 01–10 nadal działają.

## 2. Zadania średnie (11–20), po 2–4 pliki

| # | Zadanie | Gdzie model może się pomylić |
| --- | --- | --- |
| 11 | Księga przelewów: parsowanie linii tekstu → walidacja → saldo → wyciąg | kolejność błędów, numery linii, przypadki brzegowe kwot |
| 12 | Magazyn i zamówienia: rezerwacje, częściowa realizacja, zaległości | stan po kolejnych operacjach, kolejność obsługi |
| 13 | Kalkulator wyrażeń: tokenizer → parser (priorytety, nawiasy, minus unarny) → wynik | priorytety, łączność, dzielenie przez zero, błędy składni z pozycją |
| 14 | Parser pliku konfiguracyjnego (sekcje, typy) + walidacja według schematu | komentarze, duplikaty, konwersje typów, lista błędów |
| 15 | Rezerwacja sal: konflikty, rezerwacje cotygodniowe | granice przedziałów czasu, powtórzenia |
| 16 | Koszyk z promocjami: procenty, „2+1 gratis”, kupony z warunkami | kolejność promocji, zaokrąglenia |
| 17 | Cykl życia zamówienia: maszyna stanów z dziennika zdarzeń | niedozwolone przejścia, zwroty, raport błędów |
| 18 | Zależności zadań: kolejność topologiczna, wykrywanie cyklu, ścieżka krytyczna | remisy, raportowanie cyklu |
| 19 | Formatowanie tabeli tekstowej: typy kolumn, wyrównanie, skracanie | szerokości, liczby ujemne, puste wartości |
| 20 | Walidacja rekordu według schematu (typy, wymagane pola, zakresy, zagnieżdżenia) | ścieżki błędów, sortowanie listy błędów |

## 3. Zadania z efektami (21–30)

| # | Zadanie | Efekty |
| --- | --- | --- |
| 21 | Podsumowanie logów: czyta pliki z katalogu, liczy błędy na godzinę, zapisuje raport | pliki |
| 22 | Ogranicznik żądań (token bucket) | czas |
| 23 | Pamięć podręczna z czasem ważności (TTL) | czas |
| 24 | Synchronizacja katalogów: kopiuj nowe i zmienione, usuń zbędne, zwróć listę akcji | pliki |
| 25 | Losowanie próbki (Fisher–Yates według podanego algorytmu) | losowość |
| 26 | Ponawianie z rosnącym odstępem (retry/backoff) | czas, sleep |
| 27 | Import CSV (cudzysłowy, błędne wiersze) → plik wynikowy + plik błędów | pliki |
| 28 | Losowanie ważone zwycięzców bez powtórzeń | losowość |
| 29 | Wygasanie sesji: plik JSON + aktualny czas → plik wygasłych | pliki, czas |
| 30 | Symulacja gry w kości z wypisywaniem przebiegu | losowość, konsola |

## 4. Kalibracja (zaakceptowano: wersja tańsza, 10 zadań: 11, 13, 16, 17, 20, 22, 24, 25, 27, 30)

Po napisaniu zadań puszczam darmowy przebieg przez subagentów: Haiku i Opus, Python i TS, 20 nowych zadań. To 80 prób, każda z kilkoma rundami poprawek.

**Gotowe, gdy:** mamy tabelę dla obu modeli. Jeśli Opus znów ma prawie 100%, zgłaszam to od razu, zamiast dopisywać kolejne zadania.

## 5. Czego nie robię

- Nie zmieniam zadań 01–10 ani przewodników stylu, poza krótką częścią wspólną o formacie wielu plików i efektach. Ta część trafia do promptu zadania, więc dostanie ją także Klar.
- Nie wybieram zadań po wynikach. Zostają wszystkie, także te, które modele rozwiążą bez błędów. Inaczej benchmark byłby ustawiony pod konkretne języki.

## 6. Koszt (limit planu, bez dodatkowych opłat)

- Napisanie 20 zadań z testami i wzorcami w dwóch językach to dużo tekstu. Szacuję jedną długą sesję.
- Kalibracja: 80 subagentów po około 65 tys. tokenów narzutu każdy, czyli rząd 5–8 mln tokenów limitu. To dużo. Tańsza opcja: kalibracja tylko na 10 zadaniach (5 średnich + 5 z efektami), mniej więcej o połowę mniej.
