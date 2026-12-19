import fs from 'node:fs/promises';
import path from 'node:path';
import {Transaction} from '../models/transaction.js';
import {BusinessDocument} from '../models/document.js';
import {privateDocumentDir} from '../middleware/document-upload.js';
import {asyncHandler} from '../utils/async-handler.js';
import {AppError} from '../utils/app-error.js';
const txFields=['type','category','description','amount','transactionDate','clientName','projectName','paymentMethod','reference','status','notes'];
const docFields=['title','category','description','clientName','projectName'];
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
export const listTransactions=asyncHandler(async(req,res)=>{
 const {from,to,type,status}=req.query;const q={};if(type)q.type=type;if(status)q.status=status;if(from||to)q.transactionDate={...(from?{$gte:new Date(from)}:{}),...(to?{$lte:new Date(`${to}T23:59:59.999Z`)}:{})};
 const items=await Transaction.find(q).sort({transactionDate:-1,createdAt:-1}).limit(1000).lean();
 const paid=items.filter(x=>x.status==='paid');const sum=(arr)=>arr.reduce((n,x)=>n+x.amount,0);
 const income=sum(paid.filter(x=>x.type==='income'));const expenses=sum(paid.filter(x=>x.type==='expense'));const refunds=sum(paid.filter(x=>x.type==='refund'));const commissions=sum(paid.filter(x=>x.type==='commission'));
 res.json({items,summary:{income,expenses,refunds,commissions,netProfit:income-expenses-refunds-commissions,pending:sum(items.filter(x=>x.status==='pending')),count:items.length}});
});
export const createTransaction=asyncHandler(async(req,res)=>{const d=pick(req.body,txFields);if(!d.description||!d.type||!d.amount||!d.transactionDate)throw new AppError('Type, description, amount and date are required.',400);const item=await Transaction.create({...d,createdBy:req.admin._id});res.status(201).json({item});});
export const updateTransaction=asyncHandler(async(req,res)=>{const item=await Transaction.findByIdAndUpdate(req.params.id,pick(req.body,txFields),{new:true,runValidators:true});if(!item)throw new AppError('Transaction not found.',404);res.json({item});});
export const deleteTransaction=asyncHandler(async(req,res)=>{const item=await Transaction.findByIdAndDelete(req.params.id);if(!item)throw new AppError('Transaction not found.',404);res.status(204).end();});
export const listDocuments=asyncHandler(async(req,res)=>{const q={};if(req.query.category)q.category=req.query.category;if(req.query.search)q.$or=[{title:new RegExp(req.query.search,'i')},{clientName:new RegExp(req.query.search,'i')},{projectName:new RegExp(req.query.search,'i')}];res.json({items:await BusinessDocument.find(q).sort({createdAt:-1}).limit(500).select('-storedName').lean()});});
export const uploadDocument=asyncHandler(async(req,res)=>{if(!req.file)throw new AppError('Choose a supported file to upload.',400);const d=pick(req.body,docFields);if(!d.title){await fs.unlink(req.file.path).catch(()=>{});throw new AppError('Document title is required.',400);}const item=await BusinessDocument.create({...d,originalName:path.basename(req.file.originalname).slice(0,255),storedName:req.file.filename,mimeType:req.file.mimetype,size:req.file.size,uploadedBy:req.admin._id});res.status(201).json({item:{...item.toObject(),storedName:undefined}});});
export const downloadDocument=asyncHandler(async(req,res)=>{const item=await BusinessDocument.findById(req.params.id);if(!item)throw new AppError('Document not found.',404);if(!item.storedName||path.basename(item.storedName)!==item.storedName)throw new AppError('Invalid document path.',400);const file=path.resolve(privateDocumentDir,item.storedName);if(!file.startsWith(`${privateDocumentDir}${path.sep}`))throw new AppError('Invalid document path.',400);await fs.access(file).catch(()=>{throw new AppError('Document file is missing from storage.',404);});res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.download(file,item.originalName);});
export const deleteDocument=asyncHandler(async(req,res)=>{const item=await BusinessDocument.findById(req.params.id);if(!item)throw new AppError('Document not found.',404);await fs.unlink(path.resolve(privateDocumentDir,item.storedName)).catch(()=>{});await item.deleteOne();res.status(204).end();});
export const reportsOverview=asyncHandler(async(req,res)=>{
 const [leadCount,clientCount,projectCount,proposalCount,tx]=await Promise.all([
  (await import('../models/lead.js')).Lead.countDocuments(),(await import('../models/client.js')).Client.countDocuments(),
  (await import('../models/business-project.js')).BusinessProject.countDocuments(),(await import('../models/proposal.js')).Proposal.countDocuments(),
  Transaction.find({status:'paid'}).lean()
 ]);
 const total=a=>a.reduce((n,x)=>n+x.amount,0);const income=total(tx.filter(x=>x.type==='income'));const expense=total(tx.filter(x=>['expense','refund','commission'].includes(x.type)));
 const months=[];const now=new Date();for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);const next=new Date(d.getFullYear(),d.getMonth()+1,1);const rows=tx.filter(x=>new Date(x.transactionDate)>=d&&new Date(x.transactionDate)<next);months.push({month:d.toLocaleString('en-IN',{month:'short',year:'numeric'}),income:total(rows.filter(x=>x.type==='income')),outflow:total(rows.filter(x=>['expense','refund','commission'].includes(x.type)))});}
 res.json({overview:{leadCount,clientCount,projectCount,proposalCount,totalRevenue:income,totalOutflow:expense,netProfit:income-expense},monthly:months});
});
