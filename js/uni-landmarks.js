/* Solar System Lab — Universe map: landmarks that are not in the star and galaxy catalogues.
   Written by hand from published values. Positions are right ascension and declination in degrees (J2000).
   Far landmarks give their redshift z; the map turns that into a distance with the Planck 2018 model (js/cosmo.js).
   Near ones give a distance in light-years. `size` is a rough width in light-years, used only to draw a ring.
   Positions of large structures (superclusters, voids, walls) are the middle of something very big and are approximate. */
var UNI_LANDMARKS = [
  // ---- inside the Milky Way
  { name: 'Centre of the Milky Way (Sagittarius A*)', kind: 'black hole', ra: 266.41683, dec: -29.00781, ly: 26700, note: 'A black hole of about 4.3 million Suns. Everything in the galaxy circles this point. Distance from the GRAVITY team, 2019–2021.' },
  { name: 'Cygnus X-1', kind: 'black hole', ra: 299.5903, dec: 35.2016, ly: 7200, note: 'The first black hole ever found (1964). About 21 Suns in mass, circling a blue supergiant star.' },
  { name: 'Vela Pulsar', kind: 'pulsar', ra: 128.8359, dec: -45.1764, ly: 960, note: 'A dead star spinning 11 times a second, left by a supernova about 11,000 years ago.' },
  { name: 'Supernova 1987A', kind: 'supernova', ra: 83.8667, dec: -69.2697, ly: 163000, note: 'The nearest supernova seen since the telescope was invented. It is in the Large Magellanic Cloud.' },

  // ---- clusters of galaxies
  { name: 'Virgo Cluster', kind: 'galaxy cluster', ra: 187.70, dec: 12.34, ly: 53.8e6, size: 15e6, note: 'The nearest big cluster: about 1,300 galaxies. Our Local Group is being pulled towards it.' },
  { name: 'Fornax Cluster', kind: 'galaxy cluster', ra: 54.62, dec: -35.45, ly: 65.2e6, size: 6e6, note: 'The second nearest rich cluster, in the southern sky.' },
  { name: 'Antlia Cluster', kind: 'galaxy cluster', ra: 157.5, dec: -35.3, z: 0.0087, size: 6e6 },
  { name: 'Centaurus Cluster', kind: 'galaxy cluster', ra: 192.20, dec: -41.31, z: 0.0114, size: 10e6 },
  { name: 'Hydra Cluster', kind: 'galaxy cluster', ra: 159.17, dec: -27.53, z: 0.0126, size: 10e6 },
  { name: 'Norma Cluster (Great Attractor)', kind: 'galaxy cluster', ra: 243.59, dec: -60.87, z: 0.0157, size: 12e6, note: 'The heavy heart of the Great Attractor, the region our whole neighbourhood of galaxies is streaming towards. Hard to see because the Milky Way is in the way.' },
  { name: 'Perseus Cluster', kind: 'galaxy cluster', ra: 49.95, dec: 41.51, z: 0.0179, size: 12e6, note: 'One of the heaviest clusters near us, glowing in X-rays from gas at tens of millions of degrees.' },
  { name: 'Leo Cluster', kind: 'galaxy cluster', ra: 176.15, dec: 19.84, z: 0.0220, size: 10e6 },
  { name: 'Coma Cluster', kind: 'galaxy cluster', ra: 194.95, dec: 27.98, z: 0.0231, size: 20e6, note: 'More than 1,000 bright galaxies. Fritz Zwicky found the first sign of dark matter here in 1933.' },
  { name: 'Ophiuchus Cluster', kind: 'galaxy cluster', ra: 258.11, dec: -23.37, z: 0.028, size: 10e6 },
  { name: 'Abell 2199', kind: 'galaxy cluster', ra: 247.16, dec: 39.55, z: 0.0302, size: 10e6 },
  { name: 'Hercules Cluster', kind: 'galaxy cluster', ra: 241.29, dec: 17.73, z: 0.0366, size: 10e6 },
  { name: 'Shapley Supercluster', kind: 'supercluster', ra: 201.99, dec: -31.50, z: 0.048, size: 150e6, note: 'The largest gathering of galaxies in the nearby universe: more than 20 clusters.' },
  { name: 'Corona Borealis Supercluster', kind: 'supercluster', ra: 230.6, dec: 27.7, z: 0.072, size: 300e6 },
  { name: 'Abell 2218', kind: 'galaxy cluster', ra: 248.97, dec: 66.21, z: 0.176, size: 10e6, note: 'Its gravity bends the light of galaxies far behind it into thin arcs.' },
  { name: 'Abell 1689', kind: 'galaxy cluster', ra: 197.87, dec: -1.34, z: 0.183, size: 10e6 },
  { name: 'Bullet Cluster', kind: 'galaxy cluster', ra: 104.6, dec: -55.95, z: 0.296, size: 10e6, note: 'Two clusters that have passed through each other. The gas was left behind while the mass went on — strong evidence for dark matter.' },
  { name: 'Abell 370', kind: 'galaxy cluster', ra: 39.97, dec: -1.58, z: 0.375, size: 10e6 },
  { name: 'Phoenix Cluster', kind: 'galaxy cluster', ra: 356.18, dec: -42.72, z: 0.597, size: 10e6 },
  { name: 'El Gordo', kind: 'galaxy cluster', ra: 15.72, dec: -49.25, z: 0.870, size: 10e6, note: '"The fat one": the heaviest cluster known at such a great distance.' },

  // ---- very large structures and empty regions
  { name: 'Perseus–Pisces Supercluster', kind: 'supercluster', ra: 28, dec: 35, z: 0.017, size: 300e6, note: 'A long chain of galaxies across the northern autumn sky.' },
  { name: 'Local Void', kind: 'void', ra: 279.5, dec: 18, ly: 75e6, size: 150e6, note: 'A nearly empty region right next to our Local Group.' },
  { name: 'Boötes Void', kind: 'void', ra: 222.5, dec: 46, z: 0.05, size: 330e6, note: 'One of the largest known empty regions: about 330 million light-years across with only a few dozen galaxies.' },
  { name: 'Sloan Great Wall', kind: 'wall', ra: 195, dec: 4, z: 0.073, size: 1370e6, note: 'A wall of galaxies about 1.4 billion light-years long.' },

  // ---- quasars and active galaxies
  { name: 'Cygnus A', kind: 'radio galaxy', ra: 299.868, dec: 40.734, z: 0.0561, note: 'One of the strongest radio sources in the sky, powered by a black hole shooting out two jets.' },
  { name: '3C 273', kind: 'quasar', ra: 187.2779, dec: 2.0524, z: 0.1583, note: 'The first quasar ever identified (1963) and the brightest in our sky: a black hole swallowing gas and outshining its whole galaxy.' },
  { name: 'OJ 287', kind: 'quasar', ra: 133.7036, dec: 20.1085, z: 0.306, note: 'Believed to be two giant black holes circling each other every 12 years.' },
  { name: '3C 48', kind: 'quasar', ra: 24.4221, dec: 33.1598, z: 0.367 },
  { name: 'TON 618', kind: 'quasar', ra: 187.104, dec: 31.477, z: 2.219, note: 'Home of one of the heaviest black holes known: tens of billions of Suns.' },
  { name: 'S5 0014+81', kind: 'quasar', ra: 4.285, dec: 81.586, z: 3.366 },
  { name: 'ULAS J1342+0928', kind: 'quasar', ra: 205.534, dec: 9.477, z: 7.54 },
  { name: 'J0313−1806', kind: 'quasar', ra: 48.433, dec: -18.110, z: 7.642, note: 'The most distant quasar known: its black hole already weighed 1.6 billion Suns when the universe was 670 million years old.' },

  // ---- the farthest things seen
  { name: 'Earendel', kind: 'far star', ra: 24.347, dec: -8.464, z: 6.2, note: 'The most distant single star ever seen, magnified thousands of times by a galaxy cluster in front of it (Hubble, 2022).' },
  { name: 'GRB 090423', kind: 'gamma-ray burst', ra: 148.889, dec: 18.149, z: 8.2, note: 'A star that exploded when the universe was about 630 million years old.' },
  { name: 'GN-z11', kind: 'far galaxy', ra: 189.1061, dec: 62.2421, z: 10.60, note: 'The record holder from 2016 to 2022.' },
  { name: 'JADES-GS-z13-0', kind: 'far galaxy', ra: 53.1499, dec: -27.7765, z: 13.20 },
  { name: 'JADES-GS-z14-0', kind: 'far galaxy', ra: 53.0829, dec: -27.8556, z: 14.18, note: 'Found by the James Webb telescope in 2024. Its light left less than 300 million years after the Big Bang.' },
  { name: 'MoM-z14', kind: 'far galaxy', ra: 150.09, dec: 2.27, z: 14.44, approx: true, note: 'Reported in 2025 as the most distant galaxy confirmed so far. It lies in the COSMOS field; the position drawn here is only good to about a degree.' },

  // ---- our own machines
  { name: 'Voyager 1', kind: 'spacecraft', ra: 258.3, dec: 12.1, au: 172, approx: true, note: 'The farthest thing humans have made. Launched in 1977; it moves about 3.6 AU farther every year. Distance shown is for late 2026.' },
  { name: 'Voyager 2', kind: 'spacecraft', ra: 302.5, dec: -59.3, au: 144, approx: true, note: 'Launched in 1977, the only craft to visit Uranus and Neptune. Distance shown is for late 2026.' }
];
