// Local stand-in for the OSM Overpass API and for business websites, used only by the
// end-to-end test. Mode is controlled via /__mode so the test can simulate outages.
import http from 'node:http';

export function startMock(port = 0) {
  let mode = 'ok';
  let base = '';
  // Elements keyed by the OSM tag clause they match, so a query only returns what it asks for (as the real API does).
  const ELEMENTS = {
    clinic: [
      { type: 'node', id: 101, lat: 18.52, lon: 73.85, tags: { name: 'Sunrise Clinic', amenity: 'clinic', phone: '+91 20 4000 1001', 'addr:city': 'Pune', website: 'MOCK/good' } },
      { type: 'node', id: 105, tags: { name: 'Sunrise Clinic', amenity: 'clinic' } },
      { type: 'node', id: 106, tags: { amenity: 'clinic' } }
    ],
    hospital: [{ type: 'node', id: 102, lat: 18.53, lon: 73.86, tags: { name: 'Old Town Hospital', amenity: 'hospital', phone: '+91 20 4000 1002', website: 'MOCK/old' } }],
    doctors: [{ type: 'node', id: 103, lat: 18.54, lon: 73.87, tags: { name: 'No Site Dentist', amenity: 'doctors', phone: '+91 98765 43210', 'contact:whatsapp': '+91 98765 43210', email: 'hello@nosite.example' } }],
    laboratory: [{ type: 'way', id: 104, center: { lat: 18.55, lon: 73.88 }, tags: { name: 'Broken Link Diagnostics', healthcare: 'laboratory', website: 'MOCK/broken' } }],
    office: [{ type: 'node', id: 107, lat: 18.56, lon: 73.89, tags: { name: 'Zeta Digital Solutions', office: 'it', email: 'bad-email', website: 'javascript:alert(1)' } }]
  };
  const selectElements = (query) => {
    const out = [];
    if (/"amenity"="clinic"|"healthcare"="clinic"/.test(query)) out.push(...ELEMENTS.clinic);
    if (/"amenity"="hospital"/.test(query)) out.push(...ELEMENTS.hospital);
    if (/"amenity"="doctors"/.test(query)) out.push(...ELEMENTS.doctors);
    if (/"healthcare"="laboratory"/.test(query)) out.push(...ELEMENTS.laboratory);
    if (/"office"~/.test(query)) out.push(...ELEMENTS.office);
    return { elements: out };
  };
  const siteFor = (path) => {
    if (path === '/good') return { status: 200, body: '<html><head><meta name="viewport" content="width=device-width"><title>Sunrise</title></head><body><form action="/book"><input></form><p>© 2026 Sunrise</p></body></html>' };
    if (path === '/old') return { status: 200, body: '<html><head><title>Old Town</title></head><body><p>© 2019 Old Town Hospital</p></body></html>' };
    return { status: 500, body: 'error' };
  };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.url.startsWith('/__mode/')) { mode = req.url.split('/').pop(); res.end('mode=' + mode); return; }
      if (req.url.startsWith('/api/interpreter')) {
        if (mode === 'fail') { res.writeHead(500); res.end('overloaded'); return; }
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(selectElements(decodeURIComponent(body.replace(/^data=/, '')))).replaceAll('MOCK', base)); return;
      }
      const site = siteFor(req.url.split('?')[0]);
      res.writeHead(site.status, { 'Content-Type': 'text/html' }); res.end(site.body);
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve({ server, port: server.address().port, base }); }));
}
