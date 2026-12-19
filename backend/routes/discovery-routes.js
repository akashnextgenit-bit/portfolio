import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  providersList, updateProvider, testProvider, getDiscoveryConfig, updateDiscoveryConfig, runDiscovery, runDailyNow,
  listRuns, discoveryStats, listDiscovered, exportDiscovered, promoteDiscovery, checkWebsiteNow, getOutreach, updateLeadStatus
} from '../controllers/discovery-controller.js';

const router = Router();
router.use(requireAuth, requireRole('admin', 'editor'));

router.get('/providers', providersList);
router.patch('/providers/:id', updateProvider);
router.post('/providers/:id/test', testProvider);
router.get('/config', getDiscoveryConfig);
router.put('/config', updateDiscoveryConfig);
router.get('/stats', discoveryStats);
router.get('/runs', listRuns);
router.get('/export.csv', exportDiscovered);
router.post('/search', runDiscovery);
router.post('/run-daily', runDailyNow);
router.get('/', listDiscovered);
router.post('/:id/promote', promoteDiscovery);
router.post('/:id/check-website', checkWebsiteNow);
router.get('/:id/outreach', getOutreach);
router.patch('/:id/status', updateLeadStatus);

export default router;
