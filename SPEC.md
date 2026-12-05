# Klar — język programowania dla AI (dokument projektowy)

Źródło: dokument projektowy z 4.12.2026. Ten plik jest wersją roboczą dla Claude Code.

## Cel i teza

Klar (nazwa robocza) to język, w którym kod pisze AI, a człowiek go sprawdza. Optymalizujemy pod szybkie dojście do poprawnego programu i tani audyt, a nie pod wygodę pisania czy liczbę znaków.

„Efektywnie” znaczy tu cztery mierzalne rzeczy:

| Metryka | Co mierzy | Kierunek |
| --- | --- | --- |
| Iteracje do zielonych testów | ile poprawek potrzebuje AI | mniej |
| Błędy złapane przed uruchomieniem | udział błędów wykrytych przez kompilator, a nie w działaniu | więcej |
| Tokeny na zadanie | koszt pracy AI, razem ze specyfikacją w kontekście | mniej |
| Czas audytu | ile minut człowiek potrzebuje, żeby ocenić, co kod robi | mniej |

W systemie są trzy role: AI pisze, kompilator sędziuje, człowiek zatwierdza. Każda decyzja projektowa ma pomagać przynajmniej jednej z nich i nie szkodzić pozostałym.

## Paradoks danych treningowych

Nowy język ma zero danych treningowych, więc AI musi go poznać w locie, z kontekstu. Stąd główne ograniczenie: cała specyfikacja razem z przykładami musi się mieścić w około 5 tys. tokenów.

Wynikają z tego trzy reguły:

- **Znajoma składnia.** Klamry, słowa kluczowe i typy w stylu TypeScript i Rust. Model, który zgaduje składnię na podstawie TS lub Rusta, ma zgadywać dobrze.
- **Zero wyjątków od reguł.** Każda konstrukcja działa wszędzie tak samo. Każdy wyjątek kosztuje miejsce w specyfikacji i daje okazję do błędu.
- **Mało konstrukcji.** Jeśli czegoś da się nie mieć, nie ma tego w języku. Każda funkcja języka musi „zapłacić” za swoje tokeny w specyfikacji.

Konsekwencja dla projektu: Klar nie musi być lepszy od Pythona w ogóle. Ma przegonić Pythona *mimo* braku danych treningowych. Jeśli to się nie uda, i tak zostaje cenny wynik: wiemy, które cechy pomagają, i można je przenieść do ścieżki A.

## Zasady projektowe

1. **Jawność ponad zwięzłość.** AI nie męczy się pisaniem, a człowiek szybciej sprawdza kod, w którym wszystko widać. Boilerplate jest akceptowalny, magia nie.
2. **Lokalność.** Funkcję da się zrozumieć z jej sygnatury i ciała, bez czytania reszty projektu. To odpowiedź na ograniczone okno kontekstu.
3. **Jawne efekty.** Sygnatura mówi, czy funkcja czyta pliki, łączy się z siecią, losuje albo sprawdza czas. Funkcja bez `uses` jest czysta i kompilator to egzekwuje.
4. **Jeden sposób na każdą rzecz.** Jedna pętla, jeden zapis warunku, jeden kanoniczny format kodu. Mniej wyborów to mniej błędów i stabilne diffy.
5. **Kompilator jako nauczyciel.** Błędy przychodzą w formacie JSON z miejscem, przyczyną i gotową propozycją poprawki. AI czyta je bez zgadywania.
6. **Intencja przy kodzie.** Kontrakty (`requires`, `ensures`) i przykłady (`examples`) należą do definicji funkcji i są sprawdzane przy każdej kompilacji. Kod przychodzi razem z dowodem, że działa.
7. **Stabilna edycja.** Każda definicja ma stały adres (moduł plus nazwa, w ścieżce C hash treści). AI zmienia definicję, a nie „linię 247”.
8. **Bezpieczne domyślnie.** Program nie ma żadnych uprawnień, dopóki `main` ich wprost nie nada. Kod od AI można uruchomić bez strachu.

## Co zapożyczamy i od kogo

| Cecha | Skąd | Co daje AI |
| --- | --- | --- |
| Składnia klamrowa, typy po dwukropku | TypeScript, Rust | jest już w danych treningowych, więc model zgaduje poprawnie |
| Typy algebraiczne i wyczerpujące `match` | Rust, Elm, OCaml | kompilator wymusza obsłużenie każdego przypadku |
| `Result` zamiast wyjątków, `Option` zamiast null | Rust, Elm | ścieżki błędów widać w sygnaturze |
| System efektów (`uses`) | Koka, Haskell | z sygnatury wiadomo, czego funkcja dotyka |
| Kontrakty `requires` / `ensures` | Eiffel, Dafny, Ada/SPARK | intencja zapisana w sposób, który da się sprawdzić |
| Bloki `examples` przy funkcji | Pyret (`where:`), doctest w Pythonie | testy są zawsze obok kodu i zawsze uruchamiane |
| Błędy z gotową poprawką | Elm, Rust | szybka i jednoznaczna informacja zwrotna |
| Jeden kanoniczny formatter | Go (gofmt) | żadnych sporów o styl, stabilne diffy |
| Niezmienność domyślnie | Rust, Clojure | mniej ukrytych zależności między fragmentami kodu |
| Nazwane argumenty przy 2+ parametrach | Swift, Kotlin | koniec z zamienionymi argumentami |
| Kod adresowany treścią (ścieżka C) | Unison | zmiana nazw za darmo, brak konfliktów przy łączeniu |
| Uprawnienia nadawane w `main` | Deno, WASI | bezpieczne uruchamianie obcego kodu |

## Czego celowo nie ma

- **Makra i metaprogramowanie.** Kod, który pisze kod, chowa to, co się naprawdę dzieje.
- **Przeciążanie operatorów.** `a + b` zawsze znaczy to samo.
- **Niejawne konwersje.** Liczba nigdy po cichu nie staje się tekstem ani odwrotnie.
- **null, undefined i wyjątki.** Zastępują je `Option` i `Result`.
- **Dziedziczenie klas.** Zostają rekordy, unie i funkcje.
- **Stan globalny i zmienne mutowalne poza funkcją.** Łamią zasadę lokalności.
- **eval i refleksja.** Kompilator musi widzieć cały program.
- **Znaczące wcięcia.** Łatwo je zepsuć przy edycji przez „znajdź i zamień”. Bloki zamykają klamry.
- **Alternatywne zapisy.** Nie ma `while` obok `for`, operatora trójargumentowego obok `if` ani lambdy w dwóch składniach.

## Szkic języka

Słowa kluczowe po angielsku (model zna je z treningu), nazwy własne w dowolnym języku.

### Typy

- Proste: `Int`, `Dec` (liczba dziesiętna, bez błędów zaokrągleń float), `Str`, `Bool`.
- Złożone: `List<T>`, `Map<K, V>`, `Option<T>`, `Result<T, E>`.
- Własne: rekordy `{ ... }` i unie `| A | B`. Wszystko jest domyślnie niezmienne.

### Funkcja z kontraktem i przykładami

```rust
type Konto = { id: Str, saldo: Dec }

type BladPrzelewu =
  | BrakSrodkow(brakuje: Dec)
  | TaSamaOsoba

fn przelew(od: Konto, na: Konto, kwota: Dec) -> Result<(Konto, Konto), BladPrzelewu>
  requires kwota > 0
  ensures Ok(r) => r.0.saldo + r.1.saldo == od.saldo + na.saldo
{
  if od.id == na.id { return Err(TaSamaOsoba) }
  if od.saldo < kwota { return Err(BrakSrodkow(kwota - od.saldo)) }
  return Ok(({ ...od, saldo: od.saldo - kwota }, { ...na, saldo: na.saldo + kwota }))
}

examples przelew {
  przelew(od: {id: "a", saldo: 100}, na: {id: "b", saldo: 0}, kwota: 30)
    == Ok(({id: "a", saldo: 70}, {id: "b", saldo: 30}))
  przelew(od: {id: "a", saldo: 10}, na: {id: "b", saldo: 0}, kwota: 30)
    == Err(BrakSrodkow(20))
}
```

Przy wywołaniu z 2+ parametrami nazwy argumentów są obowiązkowe. Pojedynczy argument podaje się zawsze bez nazwy (`BrakSrodkow(20)`).

### Efekty i uprawnienia

```rust
fn zapiszRaport(r: Raport) -> Result<(), IoError>
  uses [Fs.write("raporty/")]
{ ... }

fn main() uses [Fs.write("raporty/"), Clock] { ... }
```

Funkcja bez `uses` jest czysta. Funkcja wywołująca musi deklarować ten sam efekt albo szerszy. Uprawnienia nadaje tylko `main`.

### Błąd kompilatora

```json
{
  "code": "E-MATCH-01",
  "where": "przelew.klar:14:3",
  "problem": "match nie obsługuje przypadku TaSamaOsoba",
  "fix": { "insert_at": "14:3", "text": "TaSamaOsoba => ..." }
}
```

Każdy błąd ma stały kod, dokładne miejsce i, gdy to możliwe, gotową poprawkę. Człowiekowi kompilator pokazuje ten sam błąd w czytelnej formie.

## Ścieżka A, B i C

Zaczynamy od A. Do B przechodzimy, gdy benchmark pokaże, że granice TypeScriptu blokują dalsze zyski. Progi bramek to propozycja do skorygowania po pierwszych pomiarach.

```
A · Podzbiór TS  --[Bramka 1]-->  B · Klar → TS  --[Bramka 2]-->  C · Pełny język (opcjonalnie)
koszt: dni                         koszt: tygodnie                  koszt: miesiące
```

- **Bramka 1 (A → B):** A bije zwykły TS, ale granice TS blokują dalsze zyski.
- **Bramka 2 (B → C):** Klar bije Pythona o ≥30% mniej iteracji, a kompilacja do TS staje się hamulcem.

**Ścieżka A: podzbiór TypeScriptu**

- Konfiguracja `strict` i `noUncheckedIndexedAccess`, zakaz `any`.
- Reguły lintera: bez dziedziczenia klas, bez `throw` (funkcje zwracają `Result`), bez mutowania argumentów, wyczerpujący `switch` na uniach.
- Efekty jako konwencja: funkcja z efektem dostaje obiekt uprawnień w parametrze (np. `fs: FsWrite`).
- Granice A: TS nie wymusza czystości funkcji i nie ma kontraktów ani bloków `examples`.

**Ścieżka B: Klar kompilowany do TS**

- Kompilator w TypeScripcie: parser → sprawdzanie typów i efektów → generowanie TS.
- Wygenerowany TS jest czytelny, więc da się go debugować i zachować.
- Biblioteki npm przez deklaracje typów, z efektem `Unsafe`.

**Ścieżka C:** własny runtime, kod adresowany treścią, dowody kontraktów (SMT).

## Plan eksperymentu

Ten sam model rozwiązuje ten sam zestaw zadań w czterech wariantach.

| Wariant | Co dostaje model w kontekście |
| --- | --- |
| Python | treść zadania i przewodnik stylu podobnej długości co spec Klar |
| TypeScript | treść zadania i przewodnik stylu podobnej długości |
| A: TS-strict | treść zadania i reguły ścieżki A |
| B: Klar | treść zadania i pełna specyfikacja Klar |

1. 30 zadań: 10 prostych (funkcje na danych), 10 średnich (kilka modułów, obsługa błędów), 10 z efektami (pliki, czas, losowość).
2. Do każdego zadania ukryte testy, których model nie widzi.
3. Pętla: model pisze kod, dostaje wynik kompilacji i jawnych testów, poprawia. Limit 5 rund.
4. Każde zadanie w każdym wariancie co najmniej 5 razy.
5. Zapis: iteracje, błędy przed i po uruchomieniu, tokeny, wynik ukrytych testów.
6. Na próbce 10 rozwiązań: czas audytu przez człowieka.

Najważniejsza kontrola: przewodniki stylu dla Pythona i TS mają długość zbliżoną do specyfikacji Klar.

## Plan pracy z Claude Code

- [x] **0. Repozytorium i SPEC.md.** Gotowe: rdzeń specyfikacji języka ma najwyżej 5 tys. tokenów.
- [x] **1. Benchmark.** Pierwsze 10 zadań z ukrytymi testami dla Pythona i TS. Gotowe: jedna komenda wypisuje tabelę wyników.
- [ ] **2. Ścieżka A.** TS strict, reguły lintera, przewodnik stylu. Gotowe: benchmark pokazuje A obok TS.
- [~] **Pośrednio: minimalny transpiler Klar → JS bez typów** (`compiler/SPEC.md`). Gotowe: wzorce 01–10 przechodzą, Haiku 10/10 (`bench/results/KLAR-PILOT.md`).
- [x] **3. Parser i sprawdzanie typów Klar.** Gotowe: typy z wnioskowaniem, wyczerpujący `match`, błędy w JSON (`compiler/SPEC-typy.md`). Pomiar podrzuconych błędów: Klar 72% przed uruchomieniem, Python 63%, TS 59% (`bench/results/TYPY-PILOT.md`). Przykład `przelew` ze „Szkicu języka” kompiluje się, a jego `examples` przechodzą.
- [x] **Efekty (`uses`), biblioteka Fs/Clock/Random/Console/Json, zadania 21–30 w Klar** (`compiler/SPEC-efekty.md`). Haiku 10/10, śr. 1,2 rundy, zero błędów efektów (`bench/results/EFEKTY-PILOT.md`).
- [ ] **4. Transpiler Klar → TS.** Gotowe: `przelew` działa, bloki `examples` się uruchamiają.
- [ ] **5. Pełny benchmark i decyzja.** 30 zadań, 4 warianty. Gotowe: tabela wyników i decyzja według bramek.

## Otwarte pytania i ryzyka

**Decyzje do potwierdzenia**

- Cel kompilacji: TypeScript czy Python? Założenie robocze: TS.
- Kontrakty: sprawdzane w działaniu programu czy dowodzone statycznie (SMT)? Założenie robocze: w działaniu, statycznie dopiero w C.
- Nazwa „Klar” jest robocza.

**Decyzje z etapu 0 (do weryfikacji benchmarkiem)**

- Rdzeń specyfikacji dla modelu jest po angielsku: `spec/klar-core.md`. Ten plik zostaje dokumentem projektowym.
- `if` i `match` są instrukcjami, nie wyrażeniami. Wartość zwraca tylko `return`. Jeden sposób zamiast dwóch; jeśli modele będą się o to potykać, benchmark to pokaże.
- `Int` ma dowolną wielkość (bez przepełnień). Zmienne `var` istnieją tylko wewnątrz funkcji. Nie ma `while`, `break` ani `continue`.
- Zasada nazwanych argumentów obowiązuje wszędzie: w funkcjach, konstruktorach wariantów, lambdach i bibliotece standardowej.
- W benchmarku dane wejściowe i wyjściowe są w JSON, a `Result` ma postać `{ok, value}` / `{ok, error}`. Klar dostanie takie samo mapowanie w etapie 4.

**Ryzyka**

- **Przewaga danych treningowych.** Klar może przegrać z Pythonem. Plan awaryjny: przenieść pomocne cechy do ścieżki A.
- **Benchmark mierzy prompt, a nie język.** Odpowiedź: kontrola długości przewodników i ukryte testy.
- **Zmiana modeli.** Benchmark trzeba powtarzać przy nowych wersjach.
- **Biblioteki npm.** Import z npm ma efekt `Unsafe`, dopóki ktoś go nie opisze.
- **Rozrost specyfikacji.** Każdy dodatek musi poprawić wynik benchmarku.
