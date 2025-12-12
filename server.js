require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const saltRounds = 10;
const mqtt = require('mqtt');

const app = express();
const PORT = 3000;
const SECRET_KEY = process.env.SECRET_KEY;

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname)));

const dbPath = path.join(__dirname, 'users.json');

// Initialize users.json if it doesn't exist
if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify([]));
}

// Helper functions
const readUsers = () => {
    if (!fs.existsSync(dbPath)) {
        return [];
    }
    const data = fs.readFileSync(dbPath, 'utf8');
    if (data.length === 0) {
        return [];
    }
    return JSON.parse(data);
};
const writeUsers = (data) => fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));

// Middleware to protect routes
const authenticateToken = (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) return res.sendStatus(401);

    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

// Routes
app.post('/register', async (req, res) => {
    const { fullName, email, password } = req.body;
    const users = readUsers();

    if (users.find(u => u.email === email)) {
        return res.status(400).send('User with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const newUser = {
        id: users.length + 1,
        fullName,
        email,
        password: hashedPassword,
        status: 'pending', // 'pending', 'approved'
        role: 'user', // 'user', 'admin'
        hasControl: false
    };

    // Make the first registered user an admin
    if (users.length === 0) {
        newUser.role = 'admin';
        newUser.status = 'approved';
    }
    
    users.push(newUser);
    writeUsers(users);
    res.status(201).send('Usuario registrado, pendiente de aprobación.');
});

app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    const users = readUsers();
    const user = users.find(u => u.email === email);

    if (!user || user.status !== 'approved') {
        return res.status(401).send('Credenciales inválidas o no aprobadas.');
    }

    const match = await bcrypt.compare(password, user.password);

    if (match) {
        const accessToken = jwt.sign({ email: user.email, fullName: user.fullName, role: user.role }, SECRET_KEY);
        res.json({ accessToken });
    } else {
        res.status(401).send('Credenciales inválidas o no aprobadas');
    }
});

// Admin routes
app.get('/admin/users', authenticateToken, (req, res) => {
    if (req.user.role !== 'admin') return res.sendStatus(403);
    const users = readUsers();
    const safeUsers = users.map(({ password, ...user }) => user);
    res.json(safeUsers);
});

app.post('/admin/approve', authenticateToken, (req, res) => {
    if (req.user.role !== 'admin') return res.sendStatus(403);
    const { userId } = req.body;
    const users = readUsers();
    const user = users.find(u => u.id === userId);
    if (user) {
        user.status = 'approved';
        writeUsers(users);
        res.send('Usuario aprovado');
    } else {
        res.status(404).send('Usuario no encontrado');
    }
});

app.post('/admin/control', authenticateToken, (req, res) => {
    if (req.user.role !== 'admin') return res.sendStatus(403);
    const { userId } = req.body;
    const users = readUsers();
    const targetUser = users.find(u => u.id === userId);
    const previousController = users.find(u => u.hasControl && u.id !== userId);

    if (!targetUser) {
        return res.status(404).send('Usuario no encontrado');
    }

    // If the target user already has control, revoke it.
    if (targetUser.hasControl) {
        targetUser.hasControl = false;
        mqttClient.publish(`control-status/${targetUser.email}`, JSON.stringify({ hasControl: false }));
    } else {
        // Revoke control from the previous user, if any
        if (previousController) {
            previousController.hasControl = false;
            mqttClient.publish(`control-status/${previousController.email}`, JSON.stringify({ hasControl: false }));
        }
        // Grant control to the new user
        targetUser.hasControl = true;
        mqttClient.publish(`control-status/${targetUser.email}`, JSON.stringify({ hasControl: true }));
    }
    
    writeUsers(users);
    // Broadcast the global equipment status change
    const newController = users.find(u => u.hasControl);
    mqttClient.publish('equipment/status', JSON.stringify({ controllingUser: newController ? newController.fullName : null }));
    res.send('Control actualizado');
});

app.post('/admin/delete', authenticateToken, (req, res) => {
    if (req.user.role !== 'admin') return res.sendStatus(403);
    const { userId } = req.body;
    let users = readUsers();
    const userToDelete = users.find(u => u.id === userId);

    if (!userToDelete) {
        return res.status(404).send('Usuario no encontrado');
    }
    // Prevent admin from deleting themselves
    if (userToDelete.role === 'admin') {
        return res.status(400).send('No eliminar una cuenta de administrador.');
    }

    // If the user had control, notify them and update global status
    if (userToDelete.hasControl) {
        mqttClient.publish(`control-status/${userToDelete.email}`, JSON.stringify({ hasControl: false }));
        mqttClient.publish('equipment/status', JSON.stringify({ controllingUser: null }));
    }

    users = users.filter(u => u.id !== userId);
    writeUsers(users);
    res.send('Usuario eleminado');
});

app.get('/user/status', authenticateToken, (req, res) => {
    const users = readUsers();
    const userInDb = users.find(u => u.email === req.user.email);
    if (userInDb) {
        // Verificar que el usuario sigue aprobado
        if (userInDb.status !== 'approved') {
            return res.status(403).json({ 
                error: 'Usuario no aprovado',
                fullName: userInDb.fullName,
                role: userInDb.role,
                hasControl: false
            });
        }
        
        res.json({
            fullName: userInDb.fullName,
            role: userInDb.role,
            hasControl: userInDb.hasControl,
            status: userInDb.status
        });
    } else {
        res.status(404).send('Usuario no encontrado');
    }
});

app.get('/control/status', (req, res) => {
    const users = readUsers();
    const controllingUser = users.find(u => u.hasControl);
    res.json({ 
        controllingUser: controllingUser ? controllingUser.fullName : null,
        hasController: !!controllingUser
    });
});

// Endpoint mejorado para proxy de publicación MQTT con verificación en tiempo real
app.post('/api/publish', authenticateToken, (req, res) => {
    const { topic, message } = req.body;
    
    // Validar que topic y message existan
    if (!topic || message === undefined) {
        return res.status(400).send('Se requiere topico y mensaje.');
    }
    
    const users = readUsers();
    const user = users.find(u => u.email === req.user.email);

    // Verificar que el usuario existe
    if (!user) {
        return res.status(404).send('Usuario no encontrado en la base de datos.');
    }

    // Verificar que el usuario está aprobado
    if (user.status !== 'approved') {
        return res.status(403).send('La cuenta de usuario no está aprobada.');
    }

    // Verificar que el usuario tiene control
    if (!user.hasControl) {
        console.log(`❌ User ${user.email} attempted to publish without control.`);
        return res.status(403).send('No tienes control para realizar esta acción.');
    }
    
    // Intentar publicar el mensaje
    mqttClient.publish(topic, message, (err) => {
        if (err) {
            console.error("❌ MQTT Publish Error:", err);
            return res.status(500).send('No se pudo publicar el mensaje al corredor MQTT.');
        }
        console.log(`✅ Published by ${user.fullName} to ${topic}: ${message}`);
        res.json({ 
            success: true, 
            message: 'Mensaje publicado exitosamente.',
            topic: topic,
            timestamp: new Date().toISOString()
        });
    });
});

// Endpoint adicional para verificar conexión MQTT del servidor
app.get('/api/mqtt/status', (req, res) => {
    res.json({
        connected: mqttClient.connected,
        reconnecting: mqttClient.reconnecting
    });
});

const mqttClient = mqtt.connect('wss://9d88d1948f1d4df5bdf956018c4fa9b9.s1.eu.hivemq.cloud:8884/mqtt', {
    username: 'carlos',
    password: 'Carlos18',
    reconnectPeriod: 1000,
    connectTimeout: 30 * 1000
});

mqttClient.on('connect', () => {
    console.log('✅ Server connected to MQTT broker');
});

mqttClient.on('error', (err) => {
    console.error('❌ MQTT Connection Error:', err);
});

mqttClient.on('reconnect', () => {
    console.log('🔄 Attempting to reconnect to MQTT broker...');
});

mqttClient.on('close', () => {
    console.log('⚠️ MQTT connection closed');
});

app.listen(PORT, () => {
    console.log(`🚀 Server is running on http://localhost:${PORT}`);
    console.log(`📡 MQTT broker: wss://9d88d1948f1d4df5bdf956018c4fa9b9.s1.eu.hivemq.cloud:8884/mqtt`);
});