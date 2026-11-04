import type { PrivacyResource } from './en';

export const pl: PrivacyResource = {
  banner: {
    accept: 'Zaakceptuj wszystko',
    body: 'Aplikacja zapisuje na tym urządzeniu wybrany motyw, język oraz wcześniej wybrane adresy. Za Twoją zgodą zbieram też w Dynatrace anonimowe statystyki użycia, które pozwalają mi rozwijać aplikację.',
    reject: 'Odrzuć opcjonalne',
    settings: 'Ustawienia',
    title: 'Twoja prywatność',
  },
  footerSettings: 'Ustawienia prywatności',
  gate: {
    body: 'Mapa jest nieaktywna do czasu wyboru ustawień prywatności w banerze poniżej.',
    title: 'Jeszcze jeden krok do mapy',
  },
  policy: {
    sections: [
      {
        paragraphs: [
          'Nazywam się Kamil Sojecki. Jestem administratorem danych osobowych przetwarzanych w tym serwisie. Kontakt: kamil@sojecki.pl.',
        ],
        title: 'Administrator',
      },
      {
        paragraphs: [
          'Aplikacja zapisuje cztery elementy w pamięci lokalnej przeglądarki. Zostają one na Twoim urządzeniu, a aplikacja nie ustawia dla nich daty wygaśnięcia:',
          'transport-heat-map-theme: wybrany motyw kolorystyczny.',
          'transport-heat-map-language: wybrany język.',
          'gdansk-transit-addresses: adresy, których szukałeś ostatnio, abyś mógł je szybko wybrać ponownie.',
          'transport-heat-map-consent: Twój wybór dotyczący prywatności i czas jego dokonania.',
          'Możesz je usunąć w dowolnym momencie w ustawieniach przeglądarki, czyszcząc dane zapisane dla tego serwisu.',
        ],
        title: 'Dane zapisane na Twoim urządzeniu',
      },
      {
        paragraphs: [
          'Serwer wysyła do Dynatrace ślady, metryki i logi dotyczące swojej pracy. Zawierają wyłącznie dane techniczne: metodę HTTP, status, czas odpowiedzi i błędy. Adresy i inne dane osobowe, które wpisujesz, nie są zapisywane w telemetrii.',
          'Podstawą prawną jest mój prawnie uzasadniony interes w prowadzeniu i zabezpieczaniu usługi. Do tego nie jest wymagana zgoda.',
        ],
        title: 'Telemetria serwera',
      },
      {
        paragraphs: [
          'Wyłącznie po zaakceptowaniu agent przeglądarkowy Dynatrace zbiera anonimową wydajność stron, błędy oraz informacje o urządzeniu i przeglądarce. Agent może zapisywać w przeglądarce pliki cookie lub identyfikatory. Dynatrace działa jako mój podmiot przetwarzający.',
          'Statystyki są domyślnie wyłączone. Zgodę możesz w dowolnym momencie wycofać w Ustawieniach prywatności w stopce, a zbieranie zostanie zatrzymane. Dane są przechowywane tylko tak długo, jak jest to potrzebne do tego celu.',
        ],
        title: 'Opcjonalne statystyki użycia',
      },
      {
        paragraphs: [
          'Masz prawo dostępu do swoich danych, ich sprostowania lub usunięcia, ograniczenia lub sprzeciwu wobec ich przetwarzania oraz wniesienia skargi do organu nadzorczego. W Polsce jest nim Prezes Urzędu Ochrony Danych Osobowych (UODO).',
          'Aby skorzystać z tych praw, napisz na adres kamil@sojecki.pl.',
        ],
        title: 'Twoje prawa',
      },
      {
        paragraphs: [
          'Zaktualizuję tę politykę, gdy zmieni się sposób przetwarzania danych w serwisie.',
        ],
        title: 'Zmiany',
      },
    ],
    title: 'Polityka prywatności',
  },
  policyLink: 'Polityka prywatności',
  settings: {
    acceptAll: 'Zaakceptuj wszystko',
    close: 'Zamknij',
    intro: 'Wybierz, co serwis może zapisywać. Wybór możesz zmienić w dowolnym momencie.',
    necessary: 'Niezbędne',
    necessaryDescription:
      'Motyw, język, historia adresów i ten wybór. Zostają na tym urządzeniu. Zawsze włączone.',
    rum: 'Statystyki użycia (Dynatrace)',
    rumDescription:
      'Anonimowa wydajność stron i błędy. Wyłączone, dopóki ich nie włączysz. Wyłączenie zatrzymuje zbieranie.',
    save: 'Zapisz wybór',
    title: 'Ustawienia prywatności',
  },
};
