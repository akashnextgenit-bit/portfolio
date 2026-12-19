# Backend integrity report

Date: 15 December 2026.

## Result: the `backend/` folder in the final package is byte-for-byte identical to the one in your original ZIP (`portfolio-main (2).zip`).

## Method

1. The original ZIP was extracted fresh into an empty folder, and a SHA-256 hash of every file under `backend/` was recorded (38 files).
2. The final package's `backend/` was produced by copying that fresh extraction and was hashed the same way.
3. The two hash lists were compared with `diff`: **no differences** (38 of 38 files, same paths, same hashes).
4. The working extraction made at the start of this session (used for reading and for tests) was hashed too: also identical to the original, so it was never modified.
5. All backend execution happened in a **separate throwaway copy** (`be-test`, with `npm ci` and a small test harness that replaces the database models with in-memory stubs). That copy is not part of the delivery.

## What was and was not changed

| Item | Status |
|---|---|
| Backend source files (server, routes, controllers, middleware, models, services, utils, scripts, test, views) | Unchanged |
| `package.json`, `package-lock.json`, `Procfile`, `render.yaml`, `.env.example`, `.gitignore`, `README.md` | Unchanged |
| Environment variables | Not touched. No `.env` file exists in the package; only `.env.example` |
| API endpoints and paths | Not renamed. Frontend base URL in `js/runtime-config.js` is unchanged: `https://portfolio-qty3.onrender.com/api/v1` |
| Database schemas / models | Unchanged |
| Authentication and admin routes | Unchanged. The frontend makes no auth or admin calls |
| `node_modules`, logs with content, uploads with content | None in the package (`logs/` and `uploads/` hold only what was in your ZIP) |

## API compatibility status (real backend code, in-memory database)

| Endpoint | Test | Result |
|---|---|---|
| `GET /api/health` | request | 200 `{success, status:"ok", message}` |
| `GET /health` | request (path used in `render.yaml`) | **404** (pre-existing; see TESTING-REPORT.md section 9) |
| `POST /api/v1/enquiries` | valid body | 201 `{message:"Enquiry received.", id}` |
| `POST /api/v1/enquiries` | 2-character message / bad email / 1-character name | 422 `{error:{message:"Validation failed", details:[{field, message:"Invalid value"}]}}` |
| `POST /api/v1/newsletter` | valid email | 201 `{message:"Subscription confirmed."}` |
| `GET /api/v1/projects`, `/posts`, `/jobs` | request | 200 `{items:[...]}` |
| `GET /api/v1/projects/:slug` | existing / unknown slug | 200 / 404 |
| `POST /api/v1/jobs/:jobId/applications` | PDF + name + email | 201 `{message:"Application received.", id}` |
| same | no file | 422 "A resume is required" |
| same | .txt file | 415 "Unsupported file type" |
| same | invalid job id | 422 |
| same | 6 MB PDF | **500 "Internal server error"** (pre-existing; frontend blocks files over 5 MB first) |
| CORS preflight | `https://akashnextgenit.vercel.app`, `http://localhost:5500` | 204 with matching `Access-Control-Allow-Origin` and credentials |
| CORS preflight | Vercel preview URL; production origin with a trailing slash | 500 (origin denied by design) |
| `GET /api/v1/admin/dashboard` | no token | 401 "Authentication required" |
| `POST /api/v1/auth/login` | empty body | 422 |
| `GET /admin` | request | 200 (serves `views/admin.html`) |

**Not verified:** admin login with real credentials, admin dashboard data, token refresh, CRUD, CSV export, email delivery, MongoDB persistence and Render hosting itself. These need the live service or a database and were outside what the test environment could reach.

## SHA-256 of every backend file (identical in original and final)

```
97d39b433c2e0d830681b1619e0dc32a0cdb89268fcbbeb0e0c7c32116fe1562  backend/.env.example
c04f616a691c54a5ed1b44d57fba6c0ea1fadbc192e0ca5bd15d885e778cee27  backend/.gitignore
906c0de1097adbf5f1b72dc770717692c80dfde4de284364b43ccf24096fc33c  backend/Procfile
fd6ac781a415bbf3a51e622eb594606b913f820209717926ad6c1a7c35e3f0b1  backend/README.md
1e04e4614db85d061b6e529fcf7ae53260d50c8e412866aa88a573d5944ca7cc  backend/config/db.js
2ce2c47ccc321e466de352fad79a0140406d67fc5caec047481d2222d75de978  backend/config/env.js
d948d775ec8d04735ffb8ddb1d20185e3e4e54f1272dfc75dd41dfeeebca2f5e  backend/controllers/admin-controller.js
520a1fae26dd9e7980447cceb365ccf0f5dfd49b9308bf6573fc7679c2d7e938  backend/controllers/auth-controller.js
1206b7e30efd19e953fcc6285fa1fb076a6b1df5fffde66689c9d7626e4b896d  backend/controllers/public-controller.js
01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b  backend/logs/.gitkeep
62418e804925863b842ba8ce084ee013486f39689e03e177790e343cd945ac0a  backend/middleware/auth.js
ecb9170be8cd9a303c00d4a693d4f3305d50bb2dec104c45c7f0a4496ea4ac6c  backend/middleware/error-handler.js
dd8542e28f610a08849a507bd4778e3900f268b3865a82d061e6391bbd6ac23a  backend/middleware/upload.js
d07858d2f7f914d10dab8943d6a13ee80f7c6734571f40805ed5b21c361fc5ad  backend/middleware/validate.js
4ca21e87195931db1e2cfb41287f492644b6e4c73fbf884e966365284f02768d  backend/models/admin.js
ffe7b3fcde59c795bafe56ecd42b183ba8f93fb83739097ee62a87a0e0055484  backend/models/application.js
d906e23844a62641b44a496457d98ae9702216692d6b94e36aad0ec630e44727  backend/models/blog.js
f76f39e409f9cfec51119d43b93bb96925205db0d1ed1335ccdb98616e3678aa  backend/models/enquiry.js
1156a9039ee8ebb28c5b6c76007b60ca65eeb84c2c5b70433bc4c957d12fe473  backend/models/job.js
f9281ba2b8cd9a427a764b06eb8871a8bfc5070353d383c96640cc8b37490656  backend/models/newsletter.js
7b8397011628c252dfd1326946609f047228d7217d7239a5ccf9021f14d3ab23  backend/models/project.js
991f34217da490450952a7ff11b469830cdf261c22ae75f1a7e486456fef61d3  backend/models/settings.js
b295319f68e3a65e390bdf198bf5edc6cde48841fb9a9b013802d8c88da4c28e  backend/package-lock.json
715fcc6b50399252fb7838d2714e6279342740ea57d0a501cd590da92dc67e7c  backend/package.json
24ea7106d1439fffed171984918424fa408cea7b9210b2ced73e55a4e18c6b32  backend/render.yaml
c0cc532dae0199b6fbd504dd901075e51e0633544a3c006d90e11f6e21a40706  backend/routes/admin-routes.js
5de166d32b5ca6f200d1246148f58f26a230153091a7b4e2e747e2cab90ab3e1  backend/routes/auth-routes.js
808bb114466980b4410839abdbbae72bca1f92acd40bcd4fab50d6f9fce9b182  backend/routes/public-routes.js
b7afad4fe5b8542879803d91f2bbabcae15957333c5e126f2bce7a3a4200002c  backend/scripts/create-admin.js
8629c55a95b847c4647ca3c1d0983b9286d12ff4e800aa8e21b92e7c5e9d574c  backend/server.js
ce414dbcae2a2ee23ddb57fe5cef0b1be6476066e138efa947c016d8c2358817  backend/services/email-service.js
72872fedc29723e7cf220bfb309b6eabe3b540ef4360dd81c61cc77ac1c11f17  backend/test/api.test.js
01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b  backend/uploads/.gitkeep
8a2b86bb7f45712f45e54a2083bd317d05bc92a6c2297e8809a20fa8d6f0b97a  backend/utils/app-error.js
4cf32337ef7849fdff218e32997e6ba1505c664f307ace8c219fec730b37ea93  backend/utils/async-handler.js
b5d6bc76152971df75e928bedb3c334bc0a955766a19d5139d79ed117c12b1b5  backend/utils/pagination.js
cb71357a21b3598e57a9f2376d8d16e5b8c2e147f5277ba4379260c35091ac8d  backend/utils/tokens.js
e363b93d300167b179422c3978f0010abf4c644f83e5e9d90d07f23ceea91bbe  backend/views/admin.html
```
