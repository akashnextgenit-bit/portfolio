import { SocialPost } from '../models/social-post.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';

const platforms = ['linkedin_founder','linkedin_company','instagram','facebook','youtube','google_business'];
const clean = (body) => {
  const out = {};
  for (const key of ['platform','title','caption','contentType','scheduledAt','status','publishedUrl','notes','hashtags','performance']) if (body[key] !== undefined) out[key] = body[key];
  if (out.scheduledAt === '') out.scheduledAt = null;
  return out;
};
export const listSocialPosts = asyncHandler(async (req,res) => {
  const filter = {};
  if (req.query.platform && platforms.includes(req.query.platform)) filter.platform = req.query.platform;
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  const items = await SocialPost.find(filter).sort({ scheduledAt: 1, updatedAt: -1 }).limit(500).lean();
  res.json({ items });
});
export const createSocialPost = asyncHandler(async (req,res) => {
  const data = clean(req.body);
  if (!platforms.includes(data.platform)) throw new AppError('Choose a valid social platform.',400);
  if (!data.caption?.trim()) throw new AppError('Caption is required.',400);
  if (data.scheduledAt && Number.isNaN(new Date(data.scheduledAt).getTime())) throw new AppError('Scheduled date is invalid.',400);
  if (data.status === 'published' && !data.publishedUrl) throw new AppError('Add the published post URL before marking it published.',400);
  const item = await SocialPost.create({ ...data, createdBy: req.admin._id });
  res.status(201).json({ item });
});
export const updateSocialPost = asyncHandler(async (req,res) => {
  const data = clean(req.body);
  if (data.platform && !platforms.includes(data.platform)) throw new AppError('Choose a valid social platform.',400);
  if (data.status === 'published' && !(data.publishedUrl || (await SocialPost.findById(req.params.id))?.publishedUrl)) throw new AppError('Add the published post URL before marking it published.',400);
  const item = await SocialPost.findByIdAndUpdate(req.params.id,data,{new:true,runValidators:true});
  if (!item) throw new AppError('Social post not found.',404);
  res.json({ item });
});
export const deleteSocialPost = asyncHandler(async (req,res) => {
  const item = await SocialPost.findByIdAndDelete(req.params.id);
  if (!item) throw new AppError('Social post not found.',404);
  res.status(204).end();
});
export const socialStats = asyncHandler(async (_req,res) => {
  const [total,drafts,scheduled,published] = await Promise.all([
    SocialPost.countDocuments(), SocialPost.countDocuments({status:{$in:['idea','draft']}}),
    SocialPost.countDocuments({status:'scheduled'}), SocialPost.countDocuments({status:'published'})
  ]);
  res.json({total,drafts,scheduled,published});
});
