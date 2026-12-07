// Entry screen settings for Solar System Lab.
// The entry screen (name + location) is shown only when `endpoint` is filled in.
// While it is empty, nobody is asked for anything and nothing is sent anywhere.
var ACCESS_CONFIG = {
  endpoint: '',            // where each entry is sent: a Google Form "formResponse" address, or your own server
  fields: {                // the name each piece of information is sent under (Google Forms use names like "entry.123456")
    name: 'name', place: 'place', lat: 'lat', lon: 'lon', when: 'when', page: 'page'
  },
  roundKm: 10,             // the position is rounded to about this many km before it is sent (0 = exact position)
  owner: 'ChromaSecure'
};
