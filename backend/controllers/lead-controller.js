import { Lead } from '../models/lead.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';

const fields = ['businessName','contactPerson','industry','city','state','email','phone','whatsapp','website','linkedin','instagram','requiredService','businessProblem','opportunity','leadSource','sourceUrl','budget','priority','status','contactDate','followUpDate','notes'];
const clean = (body) => Object.fromEntries(fields.filter(k => body[k] !== undefined).map(k => [k, typeof body[k] === 'string' ? body[k].trim() : body[k]]));
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listLeads = asyncHandler(async (req,res) => {
  const { q='', status='', industry='', city='', service='', page=1, limit=25 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (industry) filter.industry = new RegExp(escapeRegex(industry), 'i');
  if (city) filter.city = new RegExp(escapeRegex(city), 'i');
  if (service) filter.requiredService = new RegExp(escapeRegex(service), 'i');
  if (q) { const rx = new RegExp(escapeRegex(String(q).slice(0,100)), 'i'); filter.$or = ['businessName','contactPerson','email','phone','city','industry','requiredService'].map(k => ({[k]:rx})); }
  const pageNum = Math.max(1, Math.min(100000, Number(page)||1));
  const pageSize = Math.max(1, Math.min(100, Number(limit)||25));
  const [items,total] = await Promise.all([Lead.find(filter).sort({createdAt:-1}).skip((pageNum-1)*pageSize).limit(pageSize).lean(),Lead.countDocuments(filter)]);
  res.json({items,total,page:pageNum,limit:pageSize,pages:Math.ceil(total/pageSize)});
});

async function findDuplicate(data, excludeId) {
  const or = [];
  if (data.email) or.push({email:data.email.toLowerCase()});
  const digits = String(data.phone||'').replace(/\D/g,'');
  if (digits.length >= 7) or.push({phone:new RegExp(`${escapeRegex(digits.slice(-10))}$`)});
  if (data.businessName && data.city) or.push({businessName:new RegExp(`^${escapeRegex(data.businessName)}$`,'i'),city:new RegExp(`^${escapeRegex(data.city)}$`,'i')});
  if (!or.length) return null;
  const filter = {$or:or}; if (excludeId) filter._id = {$ne:excludeId};
  return Lead.findOne(filter).select('leadId businessName city email phone').lean();
}

export const createLead = asyncHandler(async(req,res) => {
  const data=clean(req.body);
  if(!data.businessName) throw new AppError('Business name is required.',400);
  const duplicate=await findDuplicate(data);
  if(duplicate) return res.status(409).json({error:{message:'Possible duplicate lead found.',duplicate}});
  const lead=await Lead.create({...data,createdBy:req.admin._id});
  res.status(201).json({item:lead});
});
export const updateLead = asyncHandler(async(req,res) => {
  const data=clean(req.body);
  if(data.businessName && !data.businessName.trim()) throw new AppError('Business name cannot be empty.',400);
  const duplicate=await findDuplicate(data,req.params.id);
  if(duplicate) return res.status(409).json({error:{message:'Possible duplicate lead found.',duplicate}});
  const item=await Lead.findByIdAndUpdate(req.params.id,data,{new:true,runValidators:true});
  if(!item) throw new AppError('Lead not found.',404);
  res.json({item});
});
export const deleteLead = asyncHandler(async(req,res)=>{const item=await Lead.findByIdAndDelete(req.params.id);if(!item)throw new AppError('Lead not found.',404);res.status(204).end();});
export const leadStats = asyncHandler(async(req,res)=>{const [total,statuses,dueToday,overdue]=await Promise.all([Lead.countDocuments(),Lead.aggregate([{$group:{_id:'$status',count:{$sum:1}}}]),Lead.countDocuments({followUpDate:{$gte:new Date(new Date().setHours(0,0,0,0)),$lt:new Date(new Date().setHours(24,0,0,0))}}),Lead.countDocuments({followUpDate:{$lt:new Date(),$ne:null},status:{$nin:['won','lost','not_interested']}})]);res.json({total,dueToday,overdue,statuses});});

function parseCsv(text) {
  const rows=[]; let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'&&quoted&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"'){quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}else cell+=c;}
  row.push(cell);if(row.some(v=>v.trim()))rows.push(row);if(!rows.length)return [];
  const headers=rows.shift().map(h=>h.trim().replace(/^\uFEFF/,''));
  return rows.map(values=>Object.fromEntries(headers.map((h,i)=>[h,values[i]??''])));
}
const csvColumns = fields;
const csvCell = value => `"${String(value??'').replace(/"/g,'""')}"`;
export const exportLeads = asyncHandler(async(req,res)=>{const items=await Lead.find({}).sort({createdAt:-1}).lean();const csv=[csvColumns.join(','),...items.map(item=>csvColumns.map(k=>csvCell(item[k] instanceof Date?item[k].toISOString():item[k])).join(','))].join('\r\n');res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="akash-nextgen-it-leads.csv"');res.send('\uFEFF'+csv);});
export const importLeads = asyncHandler(async(req,res)=>{if(!req.file)throw new AppError('Upload a CSV file.',400);const rows=parseCsv(req.file.buffer.toString('utf8'));if(rows.length>500)throw new AppError('Import is limited to 500 rows per upload.',400);let created=0,duplicates=0,invalid=0;const issues=[];for(let i=0;i<rows.length;i++){const row=rows[i];const data={};for(const key of fields)if(row[key]!==undefined)data[key]=row[key];if(!data.businessName?.trim()){invalid++;issues.push({row:i+2,reason:'Business name is required'});continue;}if(data.budget!==undefined&&data.budget!=='')data.budget=Number(data.budget);else delete data.budget;const duplicate=await findDuplicate(data);if(duplicate){duplicates++;issues.push({row:i+2,reason:`Duplicate of ${duplicate.leadId}`});continue;}try{await Lead.create({...data,createdBy:req.admin._id});created++;}catch(e){invalid++;issues.push({row:i+2,reason:e.message});}}
res.json({created,duplicates,invalid,issues:issues.slice(0,100)});});
