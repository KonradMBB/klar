# Runda A: czy przewagę Klar da się podrobić? (5.12.2026)

Specyfikacja: `bench/SPEC-runda-A.md`. Plan pochodzi z interpretacji `PODSUMOWANIE.md` przez Claude chat. Skrypt: `node bench/mutants.ts --set mine|opus`. Konfiguracje linterów: `bench/lint/`. Wyniki surowe: `2026-12-05T14-29-56-mutants-mine.jsonl`, `2026-12-05T14-45-58-mutants-opus.jsonl`, `2026-12-05T14-32-19-manual-klar-fix-haiku.jsonl`.

## Co zrobiono

1. **TS-A i Py-A**, czyli TS i Python z linterami starannego zespołu:
   - TS-A: `tsc --strict` + `noUncheckedIndexedAccess` + `noImplicitReturns` + ESLint `strictTypeChecked` (m.in. `no-unused-expressions`, `switch-exhaustiveness-check`, `no-unused-vars`) + zakaz `Date`, `Math.random` i `console`;
   - Py-A: `mypy --strict` + `--warn-unreachable` + `--extra-checks` + ruff (F, B, RET, PL, T20, zakaz `time`/`random`).
   - Kod bazowy 01–10 był czysty. Wyłączyłem jedną regułę stylistyczną: PLR1730 (`if` → `max`).
2. **Łatka w języku: efekty w typach funkcji.** Zapis `fn(Str) -> () uses [Console]`, nowy błąd `E-EFFECT-05`. Dziura z lambdą z efektem jest zamknięta dla parametrów, `let` i `return`. Nadal otwarta zostaje dla funkcji zapisanych w listach i rekordach.
3. **Nowa klasa mutantów „ukryty efekt”** na zadaniach 21–30:
   - 7 moich mutantów;
   - 4 warianty tylko dla Klar, w których błąd dopisuje też efekt do `uses`.
   Bazy Py/TS dla 21–30 to wzorce bez typów (Py) i z uwagami ESLint (TS). Mutant liczy się więc jako złapany przed uruchomieniem tylko wtedy, gdy sprawdzarka zgłasza nową uwagę, której nie było w bazie.
4. **Niezależny autor.** Świeży Opus napisał 51 mutantów: 40 dla 01–10 (8 klas) i 11 „ukrytych efektów” dla 21–30. Nie widział kompilatora, moich mutantów ani wyników. Wszystkie dały się nałożyć bez poprawek.
5. **Formatter:** `klarc fix` (`klar fmt`) mechanicznie poprawia regułę wywołań przed kompilacją. Potem powtórzony pilotaż Haiku na zadaniach 21–30.

## Wynik 1: osiem dawnych klas błędów (bez efektów)

Złapane przed uruchomieniem / liczba mutantów.

| Autor mutantów | Python | Py-A | TypeScript | TS-A | Klar |
| --- | --- | --- | --- | --- | --- |
| ja (49) | 63% | **73%** | 59% | **74%** | **72%** (+3 przez `examples`) |
| Opus (40) | 67% | **69%** | 43% | 59% | **69%** (+2 przez `examples`) |
| **razem** | 65% | **72%** | 52% | 67% | **71%** |

**Przewagę Klar nad zwykłym TS i Pythonem da się w pełni podrobić linterami.** Py-A wychodzi na równi z Klar, a TS-A blisko (z moimi mutantami nawet o włos lepiej). Skąd biorą się trafienia linterów:
- `no-unused-expressions` / B018 to ta sama reguła co klarowe `E-TYPE-08`;
- `noUncheckedIndexedAccess` działa jak `Option`;
- nowe: **nieużyta zmienna** (`no-unused-vars`, F841). Po usunięciu sprawdzenia zostaje stała albo zmienna, której nikt nie czyta. Tak lintery złapały 4 z 9 moich „pominiętych przypadków” w TS-A i 2 w Py-A. Klar nie zgłasza nieużytych zmiennych. To kandydat na regułę w języku.

TS-A ma słabość, której nie zakryje żaden linter: jeden typ liczby. Mutanty „liczby całkowite a dziesiętne” łapie Klar i Python, a TS nie łapie ich wcale (0/4).

## Wynik 2: ukryte efekty

| Autor | Python | Py-A | TypeScript | TS-A | Klar |
| --- | --- | --- | --- | --- | --- |
| ja (7; Klar 5, bo 2 nie dają się zapisać) | 0/7 | 3/7 | 0/7 | 3/7 | **4/5** |
| ja, wariant z dopisanym `uses` (tylko Klar) | – | – | – | – | 0/4 |
| Opus (11; Klar 10) | 0/11 | 3/11 | 0/11 | 4/11 | **0/10** |

**Tu wynik zależy od autora.** Moje mutanty zakładały, że błąd nie zmienia deklaracji, więc Klar łapał je przez `E-EFFECT-01` i `E-EFFECT-02`. Opus, pisząc te same rodzaje błędów w Klar, w połowie przypadków sam dopisał efekt do `uses`, bo model znający reguły tak robi. W drugiej połowie robił błędy w liczbie albo kolejności wywołań: zegar odczytany dwa razy, efekt przed walidacją, `rng` pominięte przy `i == 0`. Systemu efektów to nie dotyczy, bo wszystkie te efekty są dozwolone.

**Wniosek:** efekty w sygnaturze **nie zatrzymują** typowego błędu modelu przed uruchomieniem, bo model dopisze brakujący efekt. **Uwidaczniają** go za to w sygnaturze: recenzent widzi `uses [Clock, Console]` przy funkcji, która nie powinna nic wypisywać. To korzyść dla audytu, której nie zmierzono. Dwóch rzeczy w Klar nie da się w ogóle zapisać: obejścia podanego zegara i obejścia podanego losowania. Py-A i TS-A łapią je dopiero zakazem API, a TS-A także przez nieużyty parametr `clock`.

Raz przegapili wszyscy (opus-25: `rng` pominięte przy ostatnim kroku, gdy wynik byłby ten sam). Testy tego nie sprawdzają.

## Wynik 3: łatka w języku

Dziura z lambdą jest zamknięta. 5 nowych testów przechodzi, a wszystkie dotychczasowe rozwiązania Klar (wzorce, Haiku) kompilują się bez zmian. Specyfikacja ma teraz 4717 tokenów (limit 5000).

## Wynik 4: formatter i powtórka pilotażu

| Pilotaż efektów, Haiku, zadania 21–30 | Rozwiązane w 1. rundzie | Ukryte testy | Średnio rund |
| --- | --- | --- | --- |
| przed (EFEKTY-PILOT.md) | 8/10 | 102/102 | 1,2 |
| po: specyfikacja z łatką i formatterem, `klarc fix` w pętli | **10/10** | 102/102 | **1,0** |

Formatter poprawił 3 miejsca w 2 zadaniach (28 i 29). Bez niego te 2 zadania znów kosztowałyby drugą rundę. Reguła wywołań jest nadal łamana w ok. 20% rozwiązań, ale rzadziej niż wcześniej (3 miejsca wobec 28). Ponieważ poprawka jest mechaniczna, przestała kosztować rundy.

## Co z tego wynika dla tezy

1. **„Błędy złapane przed uruchomieniem”:** przewaga Klar w pierwszym pomiarze (72% wobec 63% i 59%) wynikała z reguł, które działają też jako lintery w TS i Pythonie. Z dobrymi linterami różnica znika: 71% Klar, 72% Py-A, 67% TS-A. Ta metryka nie uzasadnia nowego języka. Uzasadnia ścieżkę A z SPEC.md, czyli przeniesienie reguł do TS.
2. **Efekty w sygnaturze** nie są przewagą przed uruchomieniem, gdy model sam pisze `uses`. Ich możliwa wartość to audyt, a tego nie zmierzyliśmy.
3. **Zostaje to, czego TS nie podrobi:** osobne `Int` i `Dec` (Python ma to częściowo), zapisy niemożliwe do napisania (obejście podanego zegara) oraz deklaracje efektów widoczne dla recenzenta.
4. **Niezależny autor był potrzebny.** Bez niego raport mówiłby „Klar łapie 80% ukrytych efektów”, a po nim wychodzi 27% łącznie.

## Ograniczenia

- Bazy Py i TS dla zadań 21–30 to wzorce, a nie kod modelu. Uwagi, które już w nich były, odfiltrowałem przez porównanie z bazą (zapisane w skrypcie).
- Konfigurację linterów wybrałem ja, z gotowych presetów. Pełna konfiguracja jest w `bench/lint/`.
- Małe próby: 18 mutantów efektów, 1 przebieg Haiku.
- Powtórka pilotażu miała nieco inną specyfikację (łatka i zdanie o formatterze). Poprawa z 8 do 10 zadań w 1. rundzie to zasługa formattera, a nie modelu.
