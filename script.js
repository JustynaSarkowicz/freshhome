// FreshHome – zachowanie strony.
// 1) sygnały dataLayer: cta_click, form_start, form_error, lead_success
// 2) walidacja formularza demonstracyjnego (bez wysyłania danych)
// 3) przycisk pływający na telefonie
(function () {
  'use strict';

  // Lokalna warstwa danych. Sama tablica niczego nie wysyła – jest wejściem dla GTM (spotkanie 3).
  window.dataLayer = window.dataLayer || [];
  function wyslijSygnal(dane) {
    window.dataLayer.push(dane);
  }

  var FORM_ID = 'wycena';

  /* ---------- 1. Kliknięcia CTA ---------- */
  // Jeden sygnał na każde rzeczywiste kliknięcie CTA. Lokalizację bierzemy z data-cta-location.
  document.querySelectorAll('[data-cta-location]').forEach(function (cta) {
    cta.addEventListener('click', function () {
      wyslijSygnal({ event: 'cta_click', cta_location: cta.getAttribute('data-cta-location') });
    });
  });

  /* ---------- 2. Formularz ---------- */
  var form = document.getElementById('form-wycena');
  var pola = document.getElementById('pola-formularza');
  var przycisk = document.getElementById('przycisk-wyslij');
  var sukces = document.getElementById('komunikat-sukces');
  var f = {
    imie: document.getElementById('f-imie'),
    email: document.getElementById('f-email'),
    rodzaj: document.getElementById('f-rodzaj'),
    liczba: document.getElementById('f-liczba'),
    powierzchnia: document.getElementById('f-powierzchnia'),
    stopien: document.getElementById('f-stopien'),
    opis: document.getElementById('f-opis')
  };
  var polePowierzchnia = document.getElementById('pole-powierzchnia');
  var licznikOpis = document.getElementById('licznik-opis');

  var formularzRozpoczety = false; // form_start – najwyżej raz na wyświetlenie strony
  var sukcesWyslany = false;       // lead_success – najwyżej raz na wyświetlenie strony
  var dotkniete = {};              // pola, które użytkownik już opuścił

  // form_start: pierwsza zmiana wartości dowolnego pola.
  form.addEventListener('input', function () {
    if (formularzRozpoczety) return;
    formularzRozpoczety = true;
    wyslijSygnal({ event: 'form_start', form_id: FORM_ID });
  });

  // Pole powierzchni pokazujemy tylko dla dywanu.
  f.rodzaj.addEventListener('change', function () {
    var dywan = f.rodzaj.value === 'dywan';
    polePowierzchnia.hidden = !dywan;
    f.powierzchnia.disabled = !dywan;
    f.powierzchnia.required = dywan;
    if (!dywan) { f.powierzchnia.value = ''; pokazBlad('powierzchnia', ''); }
  });

  f.opis.addEventListener('input', function () {
    licznikOpis.textContent = f.opis.value.length;
  });

  // WALIDACJA: zwraca obiekt { nazwaPola: 'komunikat' } – pusty, gdy dane są poprawne.
  function sprawdz() {
    var b = {};
    var imie = f.imie.value.trim();
    if (imie.length < 2 || imie.length > 40) b.imie = 'Wpisz imię (od 2 do 40 znaków).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim())) b.email = 'Wpisz poprawny adres e-mail, np. anna@example.com.';
    if (!f.rodzaj.value) b.rodzaj = 'Wybierz rodzaj przedmiotu.';
    var n = Number(f.liczba.value);
    if (!f.liczba.value || !Number.isInteger(n) || n < 1 || n > 10) b.liczba = 'Podaj liczbę sztuk od 1 do 10.';
    if (f.rodzaj.value === 'dywan') {
      var p = Number(f.powierzchnia.value.replace(',', '.'));
      if (!f.powierzchnia.value || isNaN(p) || p < 1 || p > 40) b.powierzchnia = 'Podaj powierzchnię dywanu od 1 do 40 m².';
    }
    if (!f.stopien.value) b.stopien = 'Wybierz stopień zabrudzenia.';
    if (f.opis.value.length > 500) b.opis = 'Opis może mieć maksymalnie 500 znaków.';

    // Zgodność z walidacją HTML: pole, które przeglądarka uznaje za błędne
    // (np. test@.example.com albo 2,3 m² przy kroku 0,5), nie może dać sukcesu.
    if (!b.email && !f.email.validity.valid) b.email = 'Wpisz poprawny adres e-mail, np. anna@example.com.';
    if (f.rodzaj.value === 'dywan' && !b.powierzchnia && !f.powierzchnia.validity.valid) {
      b.powierzchnia = f.powierzchnia.validity.stepMismatch
        ? 'Podaj powierzchnię co 0,5 m², np. 2 albo 2,5.'
        : 'Podaj powierzchnię dywanu od 1 do 40 m².';
    }
    Object.keys(f).forEach(function (nazwa) {
      if (!b[nazwa] && !f[nazwa].disabled && !f[nazwa].validity.valid) b[nazwa] = 'Sprawdź to pole.';
    });
    return b;
  }

  function pokazBlad(nazwa, tekst) {
    var el = document.getElementById('b-' + nazwa);
    el.textContent = tekst;
    el.hidden = !tekst;
    f[nazwa].setAttribute('aria-invalid', tekst ? 'true' : 'false');
  }

  // Błąd przy polu pokazujemy po jego opuszczeniu; po poprawce znika na bieżąco.
  Object.keys(f).forEach(function (nazwa) {
    f[nazwa].addEventListener('blur', function () {
      dotkniete[nazwa] = true;
      pokazBlad(nazwa, sprawdz()[nazwa] || '');
    });
    f[nazwa].addEventListener('input', function () {
      if (dotkniete[nazwa]) pokazBlad(nazwa, sprawdz()[nazwa] || '');
    });
  });

  // Pierwsze kliknięcie „Wyślij” nie może przepaść: bez tego opuszczenie pola przy mousedown
  // pokazuje komunikat o błędzie, przycisk przesuwa się w dół i kliknięcie trafia obok niego.
  przycisk.addEventListener('mousedown', function (e) { e.preventDefault(); });

  // WYSŁANIE: nie ma żądania do serwera – preventDefault zatrzymuje domyślne wysłanie formularza.
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sukcesWyslany) return; // drugi sukces w tym wyświetleniu strony jest niemożliwy

    var bledy = sprawdz();
    Object.keys(f).forEach(function (nazwa) { pokazBlad(nazwa, bledy[nazwa] || ''); });
    var bledne = Object.keys(bledy);

    if (bledne.length) {
      // Błędne dane: komunikaty przy polach, brak sukcesu. Wysyłamy tylko nazwę pola, nigdy wartość.
      bledne.forEach(function (nazwa) {
        wyslijSygnal({ event: 'form_error', form_id: FORM_ID, error_field: nazwa });
      });
      f[bledne[0]].focus();
      return;
    }

    // Poprawne dane: demonstracyjny sukces. Blokujemy pola i przycisk, pokazujemy komunikat.
    sukcesWyslany = true;
    pola.disabled = true;
    sukces.hidden = false;
    sukces.focus();

    // SYGNAŁ SUKCESU – tylko tutaj, po udanej walidacji. Bez wartości wpisanych w pola.
    wyslijSygnal({ event: 'lead_success', form_id: FORM_ID });
  });

  /* ---------- Zgody (Cookiebot ładowany przez GTM) ---------- */
  // Przycisk „Ustawienia prywatności” ponownie otwiera baner zgód.
  document.getElementById('zmien-zgody').addEventListener('click', function () {
    if (window.Cookiebot && typeof window.Cookiebot.renew === 'function') window.Cookiebot.renew();
  });

  // Cofnięcie zgody: po zapisaniu nowej decyzji porównujemy ją z poprzednią.
  // Przeładowanie tylko wtedy, gdy wcześniej udzielona kategoria została cofnięta,
  // żeby wcześniej załadowane biblioteki (GA4, później Meta i Clarity) przestały działać.
  // Bez pętli: po przeładowaniu pierwsze zdarzenie tylko zapisuje stan wyjściowy.
  var KATEGORIE = ['preferences', 'statistics', 'marketing'];
  var poprzedniStan = null;

  function biezacyStan() {
    var c = (window.Cookiebot && window.Cookiebot.consent) || {};
    var stan = {};
    KATEGORIE.forEach(function (k) { stan[k] = !!c[k]; });
    return stan;
  }

  // Jeśli Cookiebot zdążył się załadować przed tym skryptem, od razu zapamiętujemy stan.
  if (window.Cookiebot && window.Cookiebot.hasResponse) poprzedniStan = biezacyStan();

  window.addEventListener('CookiebotOnConsentReady', function () {
    var nowy = biezacyStan();
    var cofnieto = poprzedniStan !== null && KATEGORIE.some(function (k) {
      return poprzedniStan[k] && !nowy[k];
    });
    poprzedniStan = nowy;
    if (cofnieto) window.location.reload();
  });

  // Clarity: po przeładowaniu strony Clarity zgłaszało ad_Storage = granted także przy
  // odrzuconym marketingu (test 31.12.2026). Gdy Clarity się uruchomi, przekazujemy mu
  // stan zgód z Cookiebota przez Consent API v2 – tylko jeśli się różni.
  function zgodaDlaClarity() {
    var c = (window.Cookiebot && window.Cookiebot.consent) || {};
    return {
      ad_Storage: c.marketing ? 'granted' : 'denied',
      analytics_Storage: c.statistics ? 'granted' : 'denied'
    };
  }

  var probyClarity = 0;
  var czekajNaClarity = setInterval(function () {
    probyClarity += 1;
    if (typeof window.clarity === 'function') {
      clearInterval(czekajNaClarity);
      // Wywołanie zwrotne „metadata” działa dopiero po uruchomieniu Clarity.
      window.clarity('metadata', function (dane, aktualizacja, zgoda) {
        var stan = zgodaDlaClarity();
        if (!zgoda || zgoda.ad_Storage !== stan.ad_Storage || zgoda.analytics_Storage !== stan.analytics_Storage) {
          window.clarity('consentv2', stan);
        }
      }, false, true, true);
    } else if (probyClarity > 60) {
      // Po 30 s bez Clarity (brak zgody na statystykę) przestajemy sprawdzać.
      clearInterval(czekajNaClarity);
    }
  }, 500);

  /* ---------- 3. Przycisk pływający (telefon) ---------- */
  // Pokazujemy go, gdy przycisk w hero zniknie z ekranu, i chowamy, gdy formularz jest widoczny.
  var sticky = document.getElementById('sticky-cta');
  var ctaHero = document.getElementById('cta-hero');
  var sekcjaFormularza = document.getElementById('wycena');
  var heroWidoczne = true;
  var formularzWidoczny = false;

  function odswiezSticky() {
    sticky.hidden = heroWidoczne || formularzWidoczny;
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (wpisy) {
      heroWidoczne = wpisy[0].isIntersecting;
      odswiezSticky();
    }).observe(ctaHero);
    new IntersectionObserver(function (wpisy) {
      formularzWidoczny = wpisy[0].isIntersecting;
      odswiezSticky();
    }).observe(sekcjaFormularza);
  }
})();
