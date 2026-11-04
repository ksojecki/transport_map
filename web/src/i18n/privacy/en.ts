export interface PrivacyPolicySection {
  paragraphs: string[];
  title: string;
}

export interface PrivacyResource {
  banner: {
    accept: string;
    body: string;
    reject: string;
    settings: string;
    title: string;
  };
  footerSettings: string;
  gate: { body: string; title: string };
  policy: {
    sections: PrivacyPolicySection[];
    title: string;
  };
  policyLink: string;
  settings: {
    acceptAll: string;
    close: string;
    intro: string;
    necessary: string;
    necessaryDescription: string;
    rum: string;
    rumDescription: string;
    save: string;
    title: string;
  };
}

export const en: PrivacyResource = {
  banner: {
    accept: 'Accept all',
    body: 'The app stores your chosen theme, language and previously used addresses on this device. With your permission, I also collect anonymous usage statistics in Dynatrace, which help me improve the app.',
    reject: 'Reject optional',
    settings: 'Settings',
    title: 'Your privacy',
  },
  footerSettings: 'Privacy settings',
  gate: {
    body: 'The map stays inactive until you choose your privacy settings in the banner below.',
    title: 'One step before the map',
  },
  policy: {
    sections: [
      {
        paragraphs: [
          'I am Kamil Sojecki. I am the controller of the personal data processed on this site. Contact: kamil@sojecki.pl.',
        ],
        title: 'Controller',
      },
      {
        paragraphs: [
          'The app saves four items in the local storage of your browser. They stay on your device, and the app sets no expiry date on them:',
          'transport-heat-map-theme: the colour theme you chose.',
          'transport-heat-map-language: the language you chose.',
          'gdansk-transit-addresses: addresses you searched for recently, so you can pick them again.',
          'transport-heat-map-consent: your privacy choice and the time you made it.',
          'You can delete them at any time in your browser settings by clearing the data stored for this site.',
        ],
        title: 'Data stored on your device',
      },
      {
        paragraphs: [
          'The server sends traces, metrics and logs about its work to Dynatrace. They contain technical data only: the HTTP method, status, timing and errors. Addresses and other personal content you enter are not stored in telemetry.',
          'The legal basis is my legitimate interest in running and securing the service. No consent is required for this.',
        ],
        title: 'Server telemetry',
      },
      {
        paragraphs: [
          'Only if you accept, the Dynatrace browser agent records anonymous page performance, errors and information about your device and browser. The agent may set cookies or identifiers in your browser. Dynatrace acts as my processor.',
          'Statistics are off by default. You can withdraw consent at any time in Privacy settings in the footer, and this stops collection. The data is kept only as long as needed for this purpose.',
        ],
        title: 'Optional usage statistics',
      },
      {
        paragraphs: [
          'You have the right to access your data, have it corrected or erased, restrict or object to its processing, and lodge a complaint with a supervisory authority. In Poland this is the President of the Personal Data Protection Office (UODO).',
          'To exercise your rights, write to kamil@sojecki.pl.',
        ],
        title: 'Your rights',
      },
      {
        paragraphs: ['I will update this policy when the way the site handles data changes.'],
        title: 'Changes',
      },
    ],
    title: 'Privacy policy',
  },
  policyLink: 'Privacy policy',
  settings: {
    acceptAll: 'Accept all',
    close: 'Close',
    intro: 'Choose what the site may store. You can change this at any time.',
    necessary: 'Necessary',
    necessaryDescription:
      'Theme, language, address history and this choice. Stays on this device. Always on.',
    rum: 'Usage statistics (Dynatrace)',
    rumDescription:
      'Anonymous page performance and errors. Off until you turn it on. Turning it off stops collection.',
    save: 'Save choice',
    title: 'Privacy settings',
  },
};
