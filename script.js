document.addEventListener('DOMContentLoaded', async () => {
    // Agregar estilos de animación para notificaciones
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from {
                transform: translateX(400px);
                opacity: 0;
            }
            to {
                transform: translateX(0);
                opacity: 1;
            }
        }
        
        @keyframes slideOut {
            from {
                transform: translateX(0);
                opacity: 1;
            }
            to {
                transform: translateX(400px);
                opacity: 0;
            }
        }
    `;
    document.head.appendChild(style);

    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/login.html';
        return;
    }

    const userStatusResponse = await fetch('/user/status', {
        headers: { 'Authorization': token }
    });

    if (!userStatusResponse.ok) {
        window.location.href = '/login.html';
        return;
    }

    const user = await userStatusResponse.json();
    document.getElementById('fullName').textContent = user.fullName;

    if (user.role === 'admin') {
        document.getElementById('admin-panel-button').style.display = 'block';
    }

    if (user.hasControl) {
        document.getElementById('control-status').textContent = 'Tienes el control.';
    } else {
        document.getElementById('control-status').textContent = 'Solo vizualización.';
        disableControls();
    }

    const controlStatusResponse = await fetch('/control/status');
    const controlStatus = await controlStatusResponse.json();
    if (controlStatus.controllingUser) {
        document.getElementById('equipment-status').textContent = `Equipo en uso de ${controlStatus.controllingUser}.`;
    } else {
        document.getElementById('equipment-status').textContent = 'Equipo esta libre.';
    }

    document.getElementById('logout-button').addEventListener('click', () => {
        localStorage.removeItem('token');
        window.location.href = '/login.html';
    });

    document.getElementById('admin-panel-button').addEventListener('click', () => {
        window.location.href = '/admin.html';
    });

    // --- MQTT Connection and Logic ---
    const client = mqtt.connect('wss://9d88d1948f1d4df5bdf956018c4fa9b9.s1.eu.hivemq.cloud:8884/mqtt', {
        username: 'carlos',
        password: 'Carlos18'
    });

    client.on("connect", () => {
        console.log("✅ Conectado a MQTT");
        console.log("🔗 Detalles de conexión:");
        console.log("  • Broker:", "9d88d1948f1d4df5bdf956018c4fa9b9.s1.eu.hivemq.cloud");
        console.log("  • Puerto:", "8884");
        console.log("  • Usuario:", "mariojuc");
        
        // Suscribirse a los topics con callbacks de verificación
        client.subscribe("mensaje/sensores", (err) => {
            if (err) {
                console.error("❌ Error suscribiendo a mensaje/sensores:", err);
            } else {
                console.log("✅ Suscrito exitosamente a: mensaje/sensores");
            }
        });
        
        client.subscribe("equipment/status", (err) => {
            if (err) {
                console.error("❌ Error suscribiendo a equipment/status:", err);
            } else {
                console.log("✅ Suscrito exitosamente a: equipment/status");
            }
        });
        
        client.subscribe("mensaje/estado_reporte", (err) => {
            if (err) {
                console.error("❌ Error suscribiendo a mensaje/estado_reporte:", err);
            } else {
                console.log("✅ Suscrito exitosamente a: mensaje/estado_reporte");
            }
        });

        const token = localStorage.getItem('token');
        const decodedToken = parseJwt(token);
        if (decodedToken && decodedToken.email) {
            const controlTopic = `control-status/${decodedToken.email}`;
            client.subscribe(controlTopic, (err) => {
                if (err) {
                    console.error(`❌ Error suscribiendo a ${controlTopic}:`, err);
                } else {
                    console.log(`✅ Suscrito exitosamente a: ${controlTopic}`);
                }
            });
        }
    });

    client.on("message", (topic, message) => {
        console.log("📩 Mensaje recibido en topic:", topic);
        console.log("📦 Contenido:", message.toString());
        
        const token = localStorage.getItem('token');
        const decodedToken = parseJwt(token);
        
        try {
            // Procesar mensaje de estado de equipos (UV y Shaker)
            if (topic === "mensaje/estado_reporte") {
                const data = JSON.parse(message.toString());
                console.log("📊 Estado de equipos recibido:", data);
                actualizarBotonDesdeRaspi("uv", data.uv);
                actualizarBotonDesdeRaspi("shaker", data.shaker);
                return;
            }

            // Procesar mensaje de control personal
            if (topic === `control-status/${decodedToken.email}`) {
                const data = JSON.parse(message.toString());
                console.log("🎮 Estado de control actualizado:", data);
                if (data.hasControl) {
                    document.getElementById('control-status').textContent = 'Tienes el control.';
                    enableControls();
                } else {
                    document.getElementById('control-status').textContent = 'Solo vizualización.';
                    disableControls();
                }
                return;
            }
            
            // Procesar mensaje de estado del equipo
            if (topic === 'equipment/status') {
                const data = JSON.parse(message.toString());
                console.log("🔧 Estado del equipo actualizado:", data);
                if (data.controllingUser) {
                    document.getElementById('equipment-status').textContent = `Equipo en uso de ${data.controllingUser}.`;
                } else {
                    document.getElementById('equipment-status').textContent = 'Equipo esta libre.';
                }
                return;
            }
            
            // Procesar mensaje de sensores
            if (topic === "mensaje/sensores") {
                const datos = JSON.parse(message.toString());
                console.log("📈 Datos de sensores recibidos:", datos);

                if (datos.ph !== undefined) {
                    agregarDato(grafPh, datos.ph);
                    document.getElementById("ph-value").textContent = datos.ph.toFixed(2);
                }

                if (datos.temperatura !== undefined) {
                    agregarDato(grafTemp, datos.temperatura);
                    document.getElementById("temperatura-value").textContent = datos.temperatura.toFixed(2);
                }

                if (datos.conductividad !== undefined) {
                    agregarDato(grafCond, datos.conductividad);
                    document.getElementById("conductividad-value").textContent = datos.conductividad.toFixed(2);
                }

                if (datos.turbidez !== undefined) {
                    agregarDato(grafTurb, datos.turbidez);
                    document.getElementById("turbidez-value").textContent = datos.turbidez.toFixed(2);
                }
                if (datos.uv !== undefined) {
                    document.getElementById("uv-value").textContent = datos.uv.toFixed(2);
                }


                if (guardando) {
                    const horaActual = new Date().toLocaleTimeString();
                    datosCSV.push([
                        horaActual,
                        datos.ph !== undefined ? datos.ph.toFixed(2) : "",
                        datos.temperatura !== undefined ? datos.temperatura.toFixed(2) : "",
                        datos.conductividad !== undefined ? datos.conductividad.toFixed(2) : "",
                        datos.turbidez !== undefined ? datos.turbidez.toFixed(2) : ""
                    ]);
                }
            }
            
        } catch (e) {
            console.error("❌ Error al procesar mensaje:", e);
            console.error("Topic:", topic);
            console.error("Mensaje:", message.toString());
        }
    });

    // Manejadores de errores MQTT
    client.on("error", (error) => {
        console.error("❌ Error de conexión MQTT:", error);
    });

    client.on("reconnect", () => {
        console.log("🔄 Intentando reconectar a MQTT...");
    });

    client.on("offline", () => {
        console.log("📴 Cliente MQTT offline");
    });

    client.on("close", () => {
        console.log("🔌 Conexión MQTT cerrada");
    });
});

function disableControls() {
    document.querySelectorAll('.panel-control button, .panel-control input').forEach(el => {
        el.disabled = true;
    });
}

function enableControls() {
    document.querySelectorAll('.panel-control button, .panel-control input').forEach(el => {
        el.disabled = false;
    });
}

function parseJwt(token) {
    try {
        return JSON.parse(atob(token.split('.')[1]));
    } catch (e) {
        return null;
    }
}

function crearGrafico(ctx, etiqueta, color) {
  return new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: etiqueta,
        data: [],
        borderColor: color,
        backgroundColor: color + '33',
        tension: 0.3
      }]
    },
    options: {
      responsive: true,
      animation: false,
      scales: {
        x: { title: { display: true, text: 'Hora' } },
        y: { beginAtZero: true, title: { display: true, text: etiqueta } }
      }
    }
  });
}

const grafPh = crearGrafico(document.getElementById('graficoPh'), 'pH', 'blue');
const grafCond = crearGrafico(document.getElementById('graficoCond'), 'Conductividad (µS/cm)', 'green');
const grafTemp = crearGrafico(document.getElementById('graficoTemp'), 'Temperatura (°C)', 'red');
const grafTurb = crearGrafico(document.getElementById('graficoTurb'), 'Turbidez (NTU)', 'orange');

function agregarDato(chart, valor) {
  const ahora = new Date().toLocaleTimeString();
  chart.data.labels.push(ahora);
  chart.data.datasets[0].data.push(parseFloat(valor));
  if (chart.data.labels.length > 20) {
    chart.data.labels.shift();
    chart.data.datasets[0].data.shift();
  }
  chart.update();
}

/* ---------------------------
   LÓGICA PARA GUARDAR EN CSV
---------------------------- */
let guardando = false;
let datosCSV = [];
const encabezados = ["Hora", "pH", "Temperatura", "Conductividad", "Turbidez"];

function toggleGuardar() {
  const boton = document.getElementById("btnGuardar");

  if (!guardando) {
    guardando = true;
    datosCSV = [];
    datosCSV.push(encabezados);
    boton.textContent = "Detener y Descargar";
    boton.classList.add("activo");
    console.log("🔴 Guardado de datos iniciado...");
  } else {
    guardando = false;
    boton.textContent = "Guardar";
    boton.classList.remove("activo");
    console.log("🟢 Guardado detenido. Generando archivo CSV...");

    const csvContent = datosCSV.map(fila => fila.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = obtenerNombreArchivo();
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    console.log("📂 Archivo CSV descargado.");
  }
}

function obtenerNombreArchivo() {
  const ahora = new Date();
  const año = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');

  return `datos_sensores_${año}-${mes}-${dia}.csv`;
}

/**
 * Verifica el estado actual de control del usuario consultando al servidor
 * @returns {Promise<boolean>} true si el usuario tiene control, false en caso contrario
 */
async function verificarControlActual() {
    const token = localStorage.getItem('token');
    if (!token) {
        console.error('No token found, cannot verify control.');
        return false;
    }

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 segundos timeout

        const response = await fetch('/user/status', {
            headers: { 'Authorization': token },
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.ok) {
            const userData = await response.json();
            return userData.hasControl === true;
        } else {
            console.error(`❌ Failed to verify control status: ${response.status}`);
            return false;
        }
    } catch (error) {
        if (error.name === 'AbortError') {
            console.error('❌ Timeout verifying control status');
            mostrarMensajeError('⏱️ Tiempo de espera agotado al verificar permisos.', 'timeout');
        } else {
            console.error('❌ Network error when verifying control:', error);
            mostrarMensajeError('🌐 Error de conexión al verificar permisos.', 'network');
        }
        return false;
    }
}

/**
 * Publica un mensaje MQTT a través del servidor
 * Verifica permisos antes de publicar
 * @param {string} topic - Topic MQTT
 * @param {string} message - Mensaje a publicar
 * @returns {Promise<boolean>} true si se publicó exitosamente, false en caso contrario
 */
async function publishToServer(topic, message) {
    const token = localStorage.getItem('token');
    if (!token) {
        console.error('No token found, cannot publish.');
        mostrarMensajeError('Error de autenticación. Por favor, inicia sesión nuevamente.', 'auth');
        return false;
    }

    // Verificar el estado de control actual antes de publicar
    const tieneControl = await verificarControlActual();
    
    if (!tieneControl) {
        console.warn('⚠️ User does not have control permission.');
        mostrarMensajeError('No tienes permisos de control. Un administrador debe otorgarte el control primero.', 'permission');
        // Actualizar UI para reflejar el estado actual
        document.getElementById('control-status').textContent = 'Solo vizualización.';
        disableControls();
        return false;
    }

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 segundos timeout

        const response = await fetch('/api/publish', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': token
            },
            body: JSON.stringify({ topic, message }),
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.ok) {
            console.log(`📤 Message sent to server for topic ${topic}: ${message}`);
            mostrarMensajeExito('Comando enviado exitosamente');
            return true;
        } else {
            const errorText = await response.text();
            console.error(`❌ Failed to publish via server: ${response.status} ${errorText}`);
            
            // Si el error es 403, significa que perdió el control
            if (response.status === 403) {
                mostrarMensajeError('Has perdido el control del equipo. Otro usuario está usando el sistema.', 'permission');
                document.getElementById('control-status').textContent = 'Solo vizualización.';
                disableControls();
            } else if (response.status === 500) {
                mostrarMensajeError('Error del servidor MQTT. Verifica que el broker esté conectado.', 'mqtt');
            } else {
                mostrarMensajeError(`Error del servidor: ${errorText}`, 'server');
            }
            return false;
        }
    } catch (error) {
        console.error('❌ Network error when trying to publish via server:', error);
        
        if (error.name === 'AbortError') {
            mostrarMensajeError('⏱️ Tiempo de espera agotado. El servidor no responde. Verifica tu conexión a internet.', 'timeout');
        } else if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
            mostrarMensajeError('🌐 Sin conexión al servidor. Verifica tu conexión a internet y que el servidor esté ejecutándose.', 'network');
        } else {
            mostrarMensajeError(`Error de red: ${error.message}`, 'network');
        }
        return false;
    }
}

/**
 * Muestra un mensaje de error al usuario
 * @param {string} mensaje - Mensaje a mostrar
 * @param {string} tipo - Tipo de error (auth, permission, network, mqtt, timeout, server)
 */
function mostrarMensajeError(mensaje, tipo) {
    // Crear o actualizar el elemento de notificación
    let notificacion = document.getElementById('notificacion-sistema');
    
    if (!notificacion) {
        notificacion = document.createElement('div');
        notificacion.id = 'notificacion-sistema';
        notificacion.style.cssText = `
            position: fixed;
            top: 80px;
            right: 20px;
            background-color: #f44336;
            color: white;
            padding: 15px 20px;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            z-index: 10000;
            max-width: 400px;
            font-family: Arial, sans-serif;
            font-size: 14px;
            animation: slideIn 0.3s ease-out;
        `;
        document.body.appendChild(notificacion);
    }

    // Iconos según el tipo de error
    const iconos = {
        auth: '🔒',
        permission: '⛔',
        network: '🌐',
        mqtt: '📡',
        timeout: '⏱️',
        server: '⚠️'
    };

    notificacion.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 24px;">${iconos[tipo] || '❌'}</span>
            <span>${mensaje}</span>
        </div>
    `;
    notificacion.style.backgroundColor = '#f44336';
    notificacion.style.display = 'block';

    // Auto-ocultar después de 5 segundos
    setTimeout(() => {
        if (notificacion) {
            notificacion.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => {
                if (notificacion && notificacion.parentNode) {
                    notificacion.remove();
                }
            }, 300);
        }
    }, 5000);
}

/**
 * Muestra un mensaje de éxito al usuario
 * @param {string} mensaje - Mensaje a mostrar
 */
function mostrarMensajeExito(mensaje) {
    let notificacion = document.getElementById('notificacion-sistema');
    
    if (!notificacion) {
        notificacion = document.createElement('div');
        notificacion.id = 'notificacion-sistema';
        notificacion.style.cssText = `
            position: fixed;
            top: 80px;
            right: 20px;
            background-color: #4CAF50;
            color: white;
            padding: 15px 20px;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            z-index: 10000;
            max-width: 400px;
            font-family: Arial, sans-serif;
            font-size: 14px;
            animation: slideIn 0.3s ease-out;
        `;
        document.body.appendChild(notificacion);
    }

    notificacion.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 24px;">✅</span>
            <span>${mensaje}</span>
        </div>
    `;
    notificacion.style.backgroundColor = '#4CAF50';
    notificacion.style.display = 'block';

    // Auto-ocultar después de 3 segundos
    setTimeout(() => {
        if (notificacion) {
            notificacion.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => {
                if (notificacion && notificacion.parentNode) {
                    notificacion.remove();
                }
            }, 300);
        }
    }, 3000);
}

function enviarOK(tipo) {
    let ml = 0;

    if (tipo === "hierro") {
        ml = Number(document.getElementById("hierro").value);
        publishToServer("mensaje/ordenes", JSON.stringify({
            comando: "hierro",
            ml: ml
        }));
    }

    if (tipo === "citrato") {
        ml = Number(document.getElementById("citrato").value);
        publishToServer("mensaje/ordenes", JSON.stringify({
            comando: "citrato",
            ml: ml
        }));
    }
}

async function toggleDispositivo(tipo, botonId) {
    const boton = document.getElementById(botonId);

    // El estado A ENVIAR depende del estado actual visual
    let estadoActual = boton.classList.contains("estado-on") ? "on" : "off";
    let nuevoEstado = estadoActual === "on" ? "off" : "on";

    await publishToServer(
        "mensaje/ordenes",
        JSON.stringify({ comando: tipo, estado: nuevoEstado })
    );

    // OJO: NO se cambia el botón aquí.
    // La interfaz se actualiza SOLO cuando la Raspberry responda.
}

function publicarAccion(accion) {
    publishToServer("mensaje/ordenes", JSON.stringify({
        comando: accion
    }));
}

function actualizarBotonDesdeRaspi(tipo, estado) {
    const botonId = tipo === "uv" ? "btnUV" : "btnShaker";
    const boton = document.getElementById(botonId);

    if (!boton) {
        console.warn(`⚠️ Botón ${botonId} no encontrado`);
        return;
    }

    console.log(`🔄 Actualizando botón ${tipo} a estado: ${estado}`);

    if (estado === "on") {
        boton.classList.remove("estado-off");
        boton.classList.add("estado-on");
        boton.textContent = "Encendido";
    } else {
        boton.classList.remove("estado-on");
        boton.classList.add("estado-off");
        boton.textContent = "Apagado";
    }
}