import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { notFound, errorHandler } from './middleware/error.js';
import { uploadsRoot } from './middleware/upload.js';

import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import patientRoutes from './routes/patientRoutes.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import departmentRoutes from './routes/departmentRoutes.js';
import opdRoutes from './routes/opdRoutes.js';
import prescriptionRoutes from './routes/prescriptionRoutes.js';
import admissionRoutes from './routes/admissionRoutes.js';
import bedRoutes from './routes/bedRoutes.js';
import wardRoutes from './routes/wardRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import pharmacyRoutes from './routes/pharmacyRoutes.js';
import laboratoryRoutes from './routes/laboratoryRoutes.js';
import billingRoutes from './routes/billingRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import searchRoutes from './routes/searchRoutes.js';

export const app = express();

app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: env.clientUrl.split(',').map((origin) => origin.trim()),
  credentials: true,
}));
app.use(express.json({ limit: '3mb' }));
app.use(express.urlencoded({ extended: true, limit: '3mb' }));
if (env.nodeEnv !== 'test') app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

app.use('/uploads', express.static(uploadsRoot, {
  maxAge: '1d',
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  },
}));

app.get('/api/health', (_req, res) => {
  res.json({ success: true, service: 'Syed Medical Core API', version: '1.0.0', time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/opd', opdRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/admissions', admissionRoutes);
app.use('/api/beds', bedRoutes);
app.use('/api/wards', wardRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/pharmacy', pharmacyRoutes);
app.use('/api/lab', laboratoryRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/search', searchRoutes);

app.use(notFound);
app.use(errorHandler);
