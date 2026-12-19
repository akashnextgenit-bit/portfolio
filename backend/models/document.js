import mongoose from 'mongoose';
const schema=new mongoose.Schema({
  title:{type:String,required:true,trim:true,maxlength:180},
  category:{type:String,enum:['proposal','quotation','agreement','invoice','client-brief','project','marketing','company','other'],default:'other',index:true},
  description:{type:String,trim:true,maxlength:1000,default:''},
  originalName:{type:String,required:true,maxlength:255},
  storedName:{type:String,required:true,unique:true},
  mimeType:{type:String,required:true,maxlength:120},
  size:{type:Number,required:true,min:1},
  clientName:{type:String,trim:true,maxlength:180,default:''},
  projectName:{type:String,trim:true,maxlength:180,default:''},
  uploadedBy:{type:mongoose.Schema.Types.ObjectId,ref:'Admin'}
},{timestamps:true});
export const BusinessDocument=mongoose.model('BusinessDocument',schema);
