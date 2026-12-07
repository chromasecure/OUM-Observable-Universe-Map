// Entry screen settings for Solar System Lab.
// The entry screen (name + location) is shown only when `endpoint` is filled in.
// While it is empty, nobody is asked for anything and nothing is sent anywhere.
var ACCESS_CONFIG = {
  // where each entry is sent: the owner's Google Form
  endpoint: 'https://docs.google.com/forms/d/e/1FAIpQLSeQzdq9BE3JSUBCnSefuPUs_g8bsL3GUUUySRhLpa_DcvWyWg/formResponse',
  fields: {                // the form's own name for each question
    name: 'entry.183981600', place: 'entry.2077872019', lat: 'entry.1197265173', lon: 'entry.192961167', when: 'entry.841490980', page: 'entry.2096879936'
  },
  roundKm: 0,              // 0 = the exact position is sent; a number rounds it to about that many km first
  owner: 'ChromaSecure'
};
