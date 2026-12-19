import mongoose from 'mongoose';
const reminderSchema=new mongoose.Schema({title:{type:String,required:true,trim:true,maxlength:180},description:{type:String,trim:true,maxlength:2000,default:''},type:{type:String,enum:['follow_up','meeting','payment','project','task','other'],default:'task',index:true},dueAt:{type:Date,required:true,index:true},status:{type:String,enum:['pending','completed','dismissed'],default:'pending',index:true},lead:{type:mongoose.Schema.Types.ObjectId,ref:'Lead',default:null,index:true},client:{type:mongoose.Schema.Types.ObjectId,ref:'Client',default:null,index:true},createdBy:{type:mongoose.Schema.Types.ObjectId,ref:'Admin'}},{timestamps:true});
reminderSchema.index({status:1,dueAt:1});
export const Reminder=mongoose.model('Reminder',reminderSchema);
