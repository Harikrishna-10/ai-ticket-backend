import mongoose from "mongoose";

const connectDb = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to the mongoDb");
  } catch (err) {
    console.error("Error connecting Database: ", err);
    process.exit(1);
  }
};
export default connectDb;
