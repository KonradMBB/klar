# Klar: język programowania dla AI. Podsumowanie prac i wyników (stan na 5.12.2026)

Dokument dla czytelnika, który nie zna projektu. Opisuje cel, to, co zbudowano, jak mierzono, wszystkie wyniki z porównaniem do Pythona i TypeScriptu oraz słabe strony pomiarów. Na końcu są pytania do interpretacji.

---

## 1. Cel i teza

Klar to eksperymentalny język, w którym **kod pisze AI, a człowiek go sprawdza**. Ma pomagać trzem rolom: AI pisze, kompilator sędziuje, człowiek zatwierdza. Dokument projektowy (`SPEC.md`) definiuje cztery mierzalne cele:

| Metryka | Kierunek |
| --- | --- |
| iteracje (rundy poprawek) do zielonych testów | mniej |
| błędy złapane przed uruchomieniem (przez kompilator) | więcej |
| tokeny na zadanie, łącznie ze specyfikacją w kontekście | mniej |
| czas audytu przez człowieka | mniej |

**Główne ograniczenie:** nowy język nie ma danych treningowych, więc model uczy się go wyłącznie z kontekstu. Cała specyfikacja dla modelu (`spec/klar-core.md`) musi się zmieścić w ~5 tys. tokenów. Dlatego Klar ma znajomą składnię (TypeScript i Rust), mało konstrukcji i zero wyjątków od reguł.

**Najważniejsze cechy języka:**
- statyczne typy;
- `Result` i `Option` zamiast wyjątków i `null`;
- wyczerpujący `match`;
- obowiązkowe nazwy argumentów przy 2+ parametrach;
- efekty w sygnaturze (`uses [Fs.read("logs/"), Clock]`), egzekwowane przez kompilator;
- kontrakty `requires` / `ensures`;
- bloki `examples` uruchamiane przy kompilacji;
- `if` i `match` są instrukcjami, nie wyrażeniami;
- jedyna pętla to `for`: nie ma `while` ani `break`;
- błędy kompilatora w formacie JSON z gotową poprawką.

**Plan z dokumentu projektowego:**
- ścieżka A: podzbiór TS z linterem;
- ścieżka B: Klar kompilowany do TS lub JS;
- ścieżka C: pełny język.

Bramka B→C wymaga, żeby Klar dawał o ≥30% mniej iteracji niż Python. Zastrzeżenie wpisane w projekt: Klar nie musi wygrać. Jeśli przegra, jego pomocne cechy przenosi się do ścieżki A.

---

## 2. Benchmark (stan przed tą sesją)

- **33 zadania** w Pythonie i TS:
  - 01–10: proste funkcje na danych;
  - 11–20: średnie, kilka modułów;
  - 21–30: z efektami (pliki, zegar, losowanie, czekanie, wypisywanie; w Py/TS podawane jako parametry funkcji);
  - 31–33: zmiany w gotowym projekcie „sklep” (~250 linii) z testami regresji.
- Każde zadanie ma jawne testy (widzi je model) i ukryte (nie widzi). Wzorcowe rozwiązania przechodzą 100%.
- **Przewodniki stylu** dla Pythona i TS mają podobną długość jak specyfikacja Klar. To główna kontrola, żeby benchmark nie mierzył długości promptu.
- **Pętla:** model pisze kod, dostaje wynik kompilacji i jawnych testów, poprawia. Limit 5 rund.
- **Tryb ręczny:** nie ma klucza API, więc rozwiązującymi są subagenci Claude Code: świeża instancja widzi tylko swój prompt i oddaje odpowiedź do pliku. Tokeny promptu i kodu szacuje się jako znaki/3. Subagent ma też stały narzut Claude Code, ~65–75 tys. tokenów na zadanie.

### Wyniki z wcześniejszych sesji (tylko Python i TS)

| Pilotaż | Kto | Wynik |
| --- | --- | --- |
| Pisanie, 10 zadań z 11–30 | Haiku 5.5 i Opus 5.5 × Py i TS | wszystko 10/10 w 1. rundzie; jedyny błąd (Haiku Py, zad. 24) wynikał z niejasnej treści, po poprawce treści 7/7 |
| Pisanie, zadania 01–10 | subagent (model niezapisany) × Py i TS | 10/10 w 1. rundzie |
| Audyt: znajdź podrzucony błąd w kodzie | Haiku, 40 wersji z błędem + 20 wzorców | 40/40 błędów znalezionych; fałszywe alarmy: Py 1/10, TS 3/10 |
| Zmiana w gotowym projekcie (31–33) | Haiku i Opus × Py i TS | 12/12 w 1. rundzie, 0 zepsutych testów regresji; TS ~10% dłuższy prompt, 15–35% dłuższy kod |

**Wniosek z tamtego etapu:** współczesne modele trafiają w sufit przy jasno opisanych zadaniach do kilkuset linii. Iteracje i błędy przed uruchomieniem nie mają czego mierzyć. Benchmark służy więc jako test, czy Klar nie jest gorszy, plus porównanie tokenów.

---

## 3. Co zbudowano w tej sesji

Kompilator Klar → JavaScript w TypeScripcie (`compiler/`, ~3200 linii, bez zależności). Powstawał etapami, każdy zaczynał się od specyfikacji zaakceptowanej przez użytkownika:

| Etap | Zawartość | Specyfikacja |
| --- | --- | --- |
| 1. Minimalny transpiler | parser całej składni, generator JS, runtime, biblioteka standardowa bez efektów, kontrakty i `examples`; kontrole bez typów (nazwy, reguła wywołań, `return` na każdej ścieżce) | `compiler/SPEC.md` |
| 2. Typy | sprawdzanie typów z wnioskowaniem (unifikacja, generyki, `Int` i `Dec` jako różne typy), wyczerpujący `match` na zagnieżdżonych wzorcach z gotowym brakującym ramieniem w błędzie, wykrywanie nieosiągalnych ramion | `compiler/SPEC-typy.md` |
| 3. Efekty | `uses` sprawdzane przez kompilator (również ścieżki plików), uprawnienia w działaniu programu, biblioteka `Fs` / `Clock` / `Random` / `Console` / `Json` | `compiler/SPEC-efekty.md` |

Do tego:
- wariant `klar` w benchmarku dla zadań 01–10 i 21–30, z moimi rozwiązaniami wzorcowymi w Klar (100% ukrytych testów);
- konwersja JSON na granicy według zadeklarowanych typów;
- 60+ testów kompilatora;
- skrypt mutacyjny `bench/mutants.ts`.

### Zmiany w specyfikacji języka po drodze

- **Niespójność:** reguła mówiła „pojedynczy argument bez nazwy”, a przykłady pisały `Circle(radius: 2.5)`. Użytkownik zdecydował: pojedynczy argument **zawsze bez nazwy**.
- Wyrażenie użyte jako instrukcja musi mieć typ `()`. Wartości nie da się porzucić po cichu; świadome porzucenie to `let _ = expr`.
- `Clock.now()` zwraca milisekundy (`Int`) zamiast typu `Instant`, który nie miał żadnych operacji.
- Pełniejsze API plików i wbudowane typy `IoError` oraz `Json`. Zasady ścieżek w `uses`: `"dir/"` obejmuje katalog i wszystko pod nim, `"./"` cały katalog roboczy.
- Znak `\r` w tekście. Wyszedł przy pisaniu rozwiązań wzorcowych: dwa zadania każą go usuwać.
- Długość specyfikacji: 3983 → 4548 tokenów (limit 5000).

---

## 4. Wyniki z tej sesji

### 4.1 Czy model umie pisać w Klar z samej specyfikacji? Zadania 01–10, kompilator bez typów

Haiku 5.5, 1 próba, do 5 rund.

| | Klar (Haiku) | Python | TypeScript |
| --- | --- | --- | --- |
| rozwiązane w 1. rundzie | 10/10 | 10/10* | 10/10* |
| ukryte testy | 147/147 | 100%* | 100%* |
| błędy kompilacji | 0 | – | – |
| prompt (śr. tokenów, szac.) | 5 028 | 4 181 | 4 259 |
| kod rozwiązania (śr. tokenów, szac.) | 398 | 500* | 503* |

\* Python i TS na 01–10 pochodzą z przebiegu subagenta bez zapisanego modelu. Haiku nie ma przebiegu Py/TS na 01–10, ale na trudniejszych zadaniach 11–30 miał 10/10 w 1. rundzie.

**Obserwacje:**
- 4 z 10 rozwiązań Haiku z własnej inicjatywy miało blok `examples`.
- 3 z 10 łamało (dopiero później ujednoliconą) regułę pojedynczego argumentu, w sumie w 12 miejscach, np. `Map.keys(map: counts)`.

### 4.2 Czy kompilator Klar łapie więcej błędów przed uruchomieniem? Pomiar podrzuconych błędów

**Metoda:**
- Do rozwiązań zadań 01–10 napisanych przez modele (Py i TS: pełne adnotacje typów, czyste pod `mypy --strict` i `tsc --strict`; Klar: rozwiązania Haiku) wstawiono **ten sam błąd w trzech językach**.
- 49 mutantów w 8 klasach ustalonych przed ich pisaniem.
- Dla każdego mutanta liczono, kto go łapie: kompilator przed uruchomieniem, dopiero testy, czy nikt.
- Mutanty bez wiernego odpowiednika w danym języku oznaczono „n/a”: Python 0, TS 3, Klar 2.

Komórka: złapane przez kompilator / liczba mutantów · złapane dopiero przez testy.

| Klasa błędu | Python (`mypy --strict`) | TypeScript (`tsc --strict`) | Klar |
| --- | --- | --- | --- |
| literówka w nazwie pola | 4/5 · t 1 | 5/5 | 5/5 |
| zły typ wartości (np. tekst zamiast liczby) | 10/10 | 10/10 | 10/10 |
| pominięty przypadek (logika) | 0/9 · t 9 | 1/9 · t 8 | 0/9 (+2 przez `examples`) · t 7 |
| zamienione argumenty tego samego typu | 0/4 · t 4 | 0/4 · t 4 | 0/4 (+1 przez `examples`) · t 3 |
| brak obsługi braku wartości (null / None / Option) | 4/5 · t 1 | 3/4 · t 1 | 5/5 |
| liczby całkowite a dziesiętne | 3/3 | 0/1 · t 1 | 3/3 |
| zgubiony `return` | 6/9 · t 3 | 6/9 · t 3 | 8/8 |
| zła liczba argumentów | 4/4 | 2/4 · t 2 | 3/3 |
| **razem przed uruchomieniem** | **31/49 (63%)** | **27/46 (59%)** | **34/47 (72%)**, z `examples` **37/47 (79%)** |

Żaden mutant nie przeszedł jednocześnie przez kompilator i testy, bo ukryte testy są mocne.

**Skąd różnica:**
- **Nieużyta wartość to błąd** (reguła dodana w tym etapie): 4 z 8 trafień Klar w klasie „zgubiony `return`”. Python i TS przyjmują `{"ok": False, ...}` albo `a - b;` jako zwykłą instrukcję. **Bez tej reguły Klar miałby 64%, czyli poziom Pythona.**
- **`Int` i `Dec` to różne typy.** TS ma jeden typ liczby, Python odróżnia `int` od `float`.
- **`Option` zamiast `undefined`.** TS przepuścił `tablica[i]` bez obsługi braku wartości, bo `--strict` nie włącza `noUncheckedIndexedAccess`.
- **Brak parametrów opcjonalnych i zmiennej liczby argumentów.** TS przyjął `join()` i `Math.max(x)`.
- **Błędów logiki** (pominięty przypadek, zamienione argumenty) **nie łapie żaden kompilator.** Jedyny wyjątek to TS z `never` w `switch`, który złapał usunięty `case`. W Klar ten sam przypadek trafił do ramienia `_`. Bloki `examples` złapały 3 błędy logiki, ale to zasługa tego, że Haiku sam je napisał.

### 4.3 Czy efekty w sygnaturze są dla modelu trudne? Zadania 21–30 w Klar

Haiku, 1 próba. Efekty deklaruje się przez `uses`. Test podstawia katalog roboczy, zegar i losowanie do runtime, a kompilator i runtime egzekwują uprawnienia.

| Zadanie | Rundy | Ukryte | Przyczyna dodatkowej rundy |
| --- | --- | --- | --- |
| 21 podsumowanie logów (pliki) | 2 | 6/6 | wywołania własnej funkcji z 2 argumentami bez nazw (`E-CALL-01`) |
| 22 limit zapytań (zegar) | 1 | 9/9 | |
| 23 cache z wygasaniem (zegar, dowolny JSON) | 1 | 9/9 | |
| 24 synchronizacja katalogów (pliki) | 1 | 8/8 | |
| 25 losowanie próbki | 1 | 10/10 | |
| 26 ponawianie z czekaniem | 1 | 14/14 | |
| 27 import CSV (pliki) | 2 | 11/11 | 20× nazwany pojedynczy argument, np. `List.len(list: xs)` (`E-CALL-05`) |
| 28 loteria (losowanie) | 1 | 13/13 | |
| 29 sesje (pliki, JSON, zegar) | 1 | 12/12 | |
| 30 gra w kości (losowanie, wypisywanie) | 1 | 10/10 | |
| **razem** | **śr. 1,2** | **102/102** | |

**Porównanie z Haiku w Py i TS** (tylko zadania 22, 24, 25, 27, 30 mają taki przebieg, sprzed tygodnia):

| | Python | TypeScript | Klar |
| --- | --- | --- | --- |
| rozwiązane w 1. rundzie (5 zadań) | 5/5 | 5/5 | 4/5 |
| prompt, 10 zadań (śr. tokenów) | 4 581 | 4 686 | 6 015 (+30%) |
| kod odpowiedzi, 5 zadań (suma tokenów) | 4 767 | 5 015 | 4 244 |

**Obserwacje:**
- **Zero błędów efektów** w 12 rundach. Haiku deklarował `uses` precyzyjnie, a funkcje pomocnicze dostawały węższe uprawnienia niż funkcja główna, np. `readInput` tylko `Fs.read("input.csv")`.
- Brak `while` nie przeszkodził: w grze bez znanej z góry długości Haiku sam użył rekurencji.
- Powtarzające się w rozwiązaniach obejścia wskazują braki w bibliotece: własne `endsWith`, własne „element listy albo wartość domyślna”, brak „ustaw element listy”.

---

## 5. Zestawienie: Klar a Python i TypeScript

| Metryka | Wynik | Pewność |
| --- | --- | --- |
| poprawność końcowa (ukryte testy) | **remis**: Klar 249/249 na 20 zadaniach; Py i TS ~100% we wszystkich pilotażach | wysoka, ale to sufit |
| iteracje | Klar **trochę gorzej**: 01–10 średnio 1,0 rundy; 21–30 średnio 1,2 (2 dodatkowe rundy, obie z reguły wywołań); Py i TS zawsze ~1,0 | średnia (1 próba, mała próbka) |
| błędy złapane przed uruchomieniem | Klar **lepiej**: 72% (79% z `examples`) wobec 63% mypy i 59% tsc | średnia: mutanty pisał autor kompilatora, a część przewagi daje reguła dodana w tym samym etapie |
| tokeny promptu | Klar **gorzej**: +20% (01–10) do +30% (21–30), bo specyfikacja urosła, a przewodników Py/TS nie wydłużano | wysoka |
| tokeny kodu | Klar **trochę lepiej**: ~10–20% mniej niż Py i TS, ale porównanie między różnymi modelami | niska |
| efekty w sygnaturze | **łatwe dla modelu**: 0 pomyłek na 10 zadaniach | średnia |
| czas audytu przez człowieka | **nie mierzony** | – |

**Najczęstszy problem w obu pilotażach Klar to reguła wywołań:** 1 argument bez nazwy, 2+ argumenty z nazwami. Model łamie ją w ok. 20–30% rozwiązań. Kompilator łapie to od razu i podaje poprawkę, więc kosztuje to rundę, nie poprawność. Prawdopodobna przyczyna: spis biblioteki w specyfikacji zapisuje funkcje jako `len(list)` i `get(list, index)`, co podsuwa pisanie nazw.

---

## 6. Zagrożenia dla wniosków (uczciwie)

1. **Efekt sufitu.** Zadania są jasno opisane i krótkie, więc wszystkie języki mają ~100%. Główne metryki z dokumentu projektowego (iteracje, bramka „≥30% mniej iteracji niż Python”) praktycznie nie mają czego mierzyć.
2. **1 próba** na kombinację zamiast planowanych 5. Różnica 1–2 rund to szum na granicy istotności.
3. **Tryb ręczny:** rozwiązującymi są subagenci Claude Code z własnym promptem systemowym i nieograniczonym myśleniem, nie czyste wywołania API. Tokeny to szacunki (znaki/3).
4. **Porównania między przebiegami:** Py i TS na 01–10 pisał inny, niezapisany model. Porównanie efektów obejmuje tylko 5 zadań sprzed tygodnia. Haiku nie dostał Py/TS na 01–10 ani na 21, 23, 26, 28, 29.
5. **Autor kompilatora pisał też mutanty, zadania i wzorce.** Klasy błędów ustalono z góry, ale wybór miejsc w kodzie mógł nieświadomie sprzyjać Klar.
6. **Nierówna długość kontekstu:** Klar dostaje o 20–30% dłuższy prompt. Przy suficie to raczej działa na niekorzyść Klar w tokenach niż na korzyść w poprawności.
7. **Kod bazowy do mutantów** pochodzi od różnych modeli. Struktura kodu wpływa na to, co da się wykryć (np. Python zapisał parę jako `list[int]` zamiast `tuple[int, int]`).

---

## 7. Decyzje podjęte przez Claude bez osobnej zgody użytkownika

Wszystkie zgłoszono w raportach cząstkowych.

- **Nieużyta wartość jako błąd** (`E-TYPE-08`): wyraźnie poprawia wynik mutantów.
- **Typ literału rekordu bez kontekstu:** zgadywany z jedynego zadeklarowanego rekordu o takim zestawie pól.
- **Nazwane argumenty funkcji przekazanej jako wartość** są dopasowywane w kolejności zapisu, gdy nazwy parametrów są nieznane.
- **Konwersja JSON na granicy według typów;** brakujące pole czyta się jako `None` albo `JNull`.
- **Nazwy pól rekordów** w benchmarku są dokładnie jak w zadaniu (`balance_cents`), wbrew regule `lowerCamel`. Tak samo robi przewodnik TS.
- **Akceptacja krótszych przewodników Py/TS** po rozroście specyfikacji Klar.
- **Porównania z wcześniejszymi przebiegami Py/TS** zamiast płacenia za powtórkę.

---

## 8. Otwarte kwestie i możliwe następne kroki

- **Reguła wywołań:** złagodzić (pojedynczy argument z nazwą albo bez), zaostrzyć (zawsze z nazwą) albo zostawić i zmienić zapis biblioteki w specyfikacji. Potem powtórzyć pilotaż.
- **Ścieżka A:** TS strict + `noUncheckedIndexedAccess` + reguły lintera (np. zakaz nieużytych wyrażeń). Przewaga Klar w mutantach wynika z cech, które da się przenieść do TS, więc ścieżka A mogłaby dojść do podobnego wyniku bez nowego języka.
- **Trudniejsze zadania,** żeby zejść z sufitu: większe projekty, niejasne wymagania, dłuższe sesje, słabsze modele.
- **Czas audytu przez człowieka:** jedyna metryka z dokumentu projektowego, której nie dotknięto.
- **Braki języka:** efekty w typach funkcji (dziura: lambdę z efektem da się przekazać do funkcji czystej), `Str.endsWith`, ustawianie elementu listy, dokładny `Dec`, moduły i `import`.

---

## 9. Pytania do interpretacji

1. Czy przy efekcie sufitu benchmark w tej formie w ogóle może rozstrzygnąć tezę Klar? Jakie zadania albo jaki pomiar dałyby rozstrzygający sygnał?
2. Jak oceniasz wynik mutantów (72% / 63% / 59%), biorąc pod uwagę zagrożenia z sekcji 6 i to, że bez reguły „nieużyta wartość to błąd” Klar ma 64%? Czy to argument za nowym językiem, czy za ścieżką A, czyli dodaniem tych reguł do TypeScriptu?
3. Reguła wywołań kosztuje rundy w 20–30% rozwiązań. Czy jej korzyść (czytelność, brak zamienionych argumentów) jest warta tej ceny? Którą wersję reguły wybrać?
4. Czy fakt, że model bez danych treningowych pisze w Klar równie poprawnie jak w Pythonie i TS, jest sam w sobie ważnym wynikiem? Co z niego wynika dla projektowania języków pod AI?
5. Które wnioski są mocne, a które to szum przy tej wielkości próby?
6. Co zrobić dalej, żeby najtaniej zdobyć najwięcej wiedzy?

---

**Pliki źródłowe w repozytorium:**
- `SPEC.md`: dokument projektowy;
- `spec/klar-core.md`: specyfikacja dla modelu;
- `compiler/SPEC*.md`: specyfikacje etapów;
- `bench/results/`: raporty `KALIBRACJA.md`, `AUDYT-PILOT.md`, `PROJEKT-PILOT.md`, `KLAR-PILOT.md`, `TYPY-PILOT.md`, `EFEKTY-PILOT.md` oraz surowe wyniki `.jsonl`;
- `bench/mutants/mutants.json`: wszystkie mutanty.

---

## 10. Dopisek: runda A (po interpretacji przez Claude chat)

Szczegóły w `bench/results/RUNDA-A.md`. Najważniejsze:

- **Lintery podrabiają przewagę Klar w błędach łapanych przed uruchomieniem.** Na 8 klasach i 89 mutantach dwóch autorów (ja i niezależny Opus) przed uruchomieniem łapią: Klar 71%, Python z `mypy` i ruff (Py-A) 72%, TS z ESLint `strictTypeChecked` i `noUncheckedIndexedAccess` (TS-A) 67%; zwykły Python 65%, zwykły TS 52%. Jedyna trwała różnica to `Int` / `Dec` wobec jednego typu liczby w TS.
- **Ukryte efekty:** wynik zależy od autora mutantów. U mnie Klar 4/5, u niezależnego Opusa 0/10. Model piszący w Klar dopisuje brakujący efekt do `uses` albo myli się w liczbie i kolejności wywołań, a tego system efektów nie wykrywa. Efekty w sygnaturze to więc korzyść dla audytu (widać je), nie dla kompilatora. Audytu nie zmierzono.
- **Dziura z lambdą** jest zamknięta: efekty w typach funkcji, `fn(T) -> U uses [...]`.
- **Formatter** (`klar fmt` poprawia regułę wywołań): powtórka pilotażu 21–30 dała Haiku 10/10 w 1. rundzie, wcześniej 8/10. Reguła jest nadal łamana, ale poprawka jest mechaniczna.
- **Nowy kandydat na regułę Klar:** nieużyte zmienne jako błąd. Lintery łapały nimi część pominiętych przypadków.

**Bilans:** pomiary nie wskazują przewagi nowego języka w poprawności ani w błędach łapanych przed uruchomieniem. Wskazują zestaw reguł (nieużyte wyrażenia i zmienne, `Option` zamiast indeksowania bez sprawdzenia, brak parametrów opcjonalnych, osobne typy całkowite i dziesiętne), który da się wdrożyć w TS i Pythonie, czyli ścieżkę A z dokumentu projektowego. Nietknięte zostają czas audytu przez człowieka i zejście z sufitu.

---

## 11. Dopisek: pilotaż kontraktów i fuzzingu (próba „przełomu”)

Szczegóły w `bench/results/KONTRAKTY-PILOT.md`. Pytanie: czy kontrakty Klar, które kompilator sam sprawdza na setkach wygenerowanych danych, łapią błędy logiki, których nie łapie żaden kompilator ani linter?

- **Na 50 mutantach logiki od niezależnego autora** przed testami zadania łapią: zwykły Python i TS 0%, **Python z testami własności (`hypothesis`) 89%**, **TS z testami własności (`fast-check`) 78%**, Klar z kontraktami i fuzzingiem 50%. Z tych 50% fuzzing dał jedno trafienie, a większość pochodzi z bloków `examples`.
- **Przyczyna:** model pisał słabe kontrakty (ograniczenia typu `s >= 0`), a w testach własności pisał generatory poprawnych danych i porównanie z implementacją wzorcową. O skuteczności decyduje forma sprawdzenia, nie język.
- **Bez polecenia** żaden model nie pisze kontraktów ani testów własności. Za ciasny kontrakt raz sam wprowadził błąd do programu.
- **Wynik praktyczny, niezależny od języka:** polecenie „napisz testy własności” podnosi wykrywanie błędów logiki w kodzie AI przed uruchomieniem testów z 0% do 78–89%.
- **Propozycja dla Klar:** blok własności z generatorem (`examples` z kwantyfikatorem) zamiast samych `ensures`. To tani następny pilotaż.
