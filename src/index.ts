import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import imageRoutes from "./routes/imageRoutes";

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json()); // Built-in body parser for JSON
app.use(bodyParser.urlencoded({ extended: true })); // Optional: handle URL-encoded payloads

// Routes
app.use('/locate', imageRoutes);
app.get('/', (req, res) => {
    res.send('Welcome 😊');
  })
// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port:${PORT}`);
});
