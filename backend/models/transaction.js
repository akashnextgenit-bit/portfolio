import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  type:{type:String,enum:['income','expense','refund','commission'],required:true,index:true},
  category:{type:String,trim:true,maxlength:100,default:'Other'},
  description:{type:String,trim:true,required:true,maxlength:500},
  amount:{type:Number,required:true,min:0.01},
  currency:{type:String,uppercase:true,default:'INR',enum:['INR']},
  transactionDate:{type:Date,required:true,index:true},
  clientName:{type:String,trim:true,maxlength:180,default:''},
  projectName:{type:String,trim:true,maxlength:180,default:''},
  paymentMethod:{type:String,trim:true,maxlength:80,default:''},
  reference:{type:String,trim:true,maxlength:160,default:''},
  status:{type:String,enum:['paid','pending','cancelled'],default:'paid',index:true},
  notes:{type:String,trim:true,maxlength:2000,default:''},
  createdBy:{type:mongoose.Schema.Types.ObjectId,ref:'Admin'}
},{timestamps:true});
schema.index({transactionDate:-1,type:1});
export const Transaction=mongoose.model('Transaction',schema);
