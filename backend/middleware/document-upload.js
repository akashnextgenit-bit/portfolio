import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {AppError} from '../utils/app-error.js';
const here=path.dirname(fileURLToPath(import.meta.url));
export const privateDocumentDir=path.resolve(here,'../private-documents');
fs.mkdirSync(privateDocumentDir,{recursive:true});
const allowed=new Map([
 ['application/pdf','.pdf'],['image/jpeg','.jpg'],['image/png','.png'],
 ['application/vnd.openxmlformats-officedocument.wordprocessingml.document','.docx'],
 ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.xlsx'],
 ['text/csv','.csv'],['text/plain','.txt']
]);
export const documentUpload=multer({
 storage:multer.diskStorage({destination:privateDocumentDir,filename:(req,file,cb)=>cb(null,`${crypto.randomUUID()}${allowed.get(file.mimetype)||'.bin'}`)}),
 limits:{fileSize:10*1024*1024,files:1},
 fileFilter:(req,file,cb)=>allowed.has(file.mimetype)?cb(null,true):cb(new AppError('Allowed files: PDF, JPG, PNG, DOCX, XLSX, CSV and TXT (max 10 MB).',415))
});
