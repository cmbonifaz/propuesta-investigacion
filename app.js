/**
 * MAIA: Immersive IP Subnetting Simulator & Tutor
 * Department of Computer Science - ESPE University
 * Project Prototype: Pedagogy-first, DUA/TPACK Aligned
 */

// ==========================================================================
// 1. Initial State & Data Models
// ==========================================================================

const devices = {
  PCA: {
    name: "PC-A",
    ip: "192.168.10.10",
    cidr: 25,
    gateway: "192.168.10.1",
    nodeId: "node-pca"
  },
  PCB: {
    name: "PC-B",
    ip: "192.168.10.20",
    cidr: 25,
    gateway: "192.168.10.1",
    nodeId: "node-pcb"
  },
  PCC: {
    name: "PC-C",
    ip: "192.168.10.140",
    cidr: 25,
    gateway: "192.168.10.129",
    nodeId: "node-pcc"
  },
  R1: {
    name: "Router-R1",
    g0: "192.168.10.1",
    g1: "192.168.10.129",
    cidr: 25,
    nodeId: "node-r1"
  }
};

let selectedDevice = "PCA";
let pingMode = false;
let competencyScore = 0;
let xapiCount = 0;
let currentChallenge = 1;
let cognitiveLoad = 20; // Simulated DUA metric (%)

// Challenge Specifications
const challenges = {
  1: {
    title: "Reto 1: Segmentación ESPE",
    desc: "El departamento de TI de la ESPE requiere subnetear la red 192.168.10.0/24. Se necesitan dos subredes de al menos 50 hosts cada una. Configura PC-A (Subred 1) y PC-C (Subred 2) con una máscara de red adecuada y sus respectivas puertas de enlace (R1) para que se comuniquen a través del Router.",
    verify: () => {
      // Requirements for Challenge 1:
      // Subnets must be /25 (gives 2 subnets of 126 hosts each, satisfying >= 50 hosts).
      // PCA must be in Subnet 1: 192.168.10.2 to 192.168.10.126. Mask: /25. Gateway: R1's g0 interface (192.168.10.1)
      // PCC must be in Subnet 2: 192.168.10.130 to 192.168.10.254. Mask: /25. Gateway: R1's g1 interface (192.168.10.129)
      // R1 must have correct interface IPs and CIDR /25.
      
      const pcaSubnet = getSubnetDetails(devices.PCA.ip, devices.PCA.cidr);
      const pccSubnet = getSubnetDetails(devices.PCC.ip, devices.PCC.cidr);
      const r1g0Subnet = getSubnetDetails(devices.R1.g0, devices.R1.cidr);
      const r1g1Subnet = getSubnetDetails(devices.R1.g1, devices.R1.cidr);

      const condPCA = (devices.PCA.cidr === 25 && pcaSubnet.networkId === "192.168.10.0" && devices.PCA.gateway === devices.R1.g0 && devices.PCA.ip !== devices.R1.g0);
      const condPCC = (devices.PCC.cidr === 25 && pccSubnet.networkId === "192.168.10.128" && devices.PCC.gateway === devices.R1.g1 && devices.PCC.ip !== devices.R1.g1);
      const condRouter = (devices.R1.cidr === 25 && r1g0Subnet.networkId === "192.168.10.0" && r1g1Subnet.networkId === "192.168.10.128");

      return condPCA && condPCC && condRouter;
    },
    hint: "Pista de MAIA: Para obtener al menos 50 hosts, la máscara /25 es la idónea (255.255.255.128). La Subred 1 va de .0 a .127 y la Subred 2 de .128 a .255. El Router R1 debe ser la puerta de enlace (.1 para Subred 1 y .129 para Subred 2)."
  },
  2: {
    title: "Reto 2: Optimización de Subredes (VLSM)",
    desc: "Ahora, el laboratorio de PC-B requiere albergar un máximo de 30 hosts. Para evitar el desperdicio de direcciones IP, reconfigura PC-B en una nueva subred optimizada con una máscara /27 (que soporta hasta 30 hosts útiles). Configura PC-B en la red 192.168.10.32/27, con R1 como gateway en 192.168.10.33.",
    verify: () => {
      // Requirements for Challenge 2:
      // PCB must be in 192.168.10.32/27. Usable range: 192.168.10.33 - 192.168.10.62.
      // PCB Gateway: 192.168.10.33. PCB IP: between .34 and .62.
      const pcbSubnet = getSubnetDetails(devices.PCB.ip, devices.PCB.cidr);
      const condPCB = (devices.PCB.cidr === 27 && pcbSubnet.networkId === "192.168.10.32" && devices.PCB.gateway === "192.168.10.33" && devices.PCB.ip !== "192.168.10.33");
      return condPCB;
    },
    hint: "Pista de MAIA: Con un prefijo /27, la máscara de subred es 255.255.255.224. La red inicia en .32, la primera IP utilizable es la .33 (para el router gateway) y las siguientes para las PCs."
  }
};

// ==========================================================================
// 2. Page Initialization & Event Handlers
// ==========================================================================

window.addEventListener("DOMContentLoaded", () => {
  // Select PC-A by default
  selectDevice("PCA");
  updateLrsStats();
  
  // Set default badges
  updateDeviceBadges();
});

// Update device badge labels on the screen
function updateDeviceBadges() {
  document.getElementById("badge-pca").innerText = `${devices.PCA.ip}/${devices.PCA.cidr}`;
  document.getElementById("badge-pcb").innerText = `${devices.PCB.ip}/${devices.PCB.cidr}`;
  document.getElementById("badge-pcc").innerText = `${devices.PCC.ip}/${devices.PCC.cidr}`;
  document.getElementById("badge-r1").innerText = `g0/0: ${devices.R1.g0} | g0/1: ${devices.R1.g1}`;
}

// Select which device to configure
function selectDevice(devId) {
  selectedDevice = devId;
  
  // Remove active styling from all nodes and add to selected
  document.querySelectorAll(".net-node").forEach(node => {
    node.classList.remove("active");
    node.classList.remove("pulse-active");
  });
  
  const activeNode = document.getElementById(devices[devId].nodeId);
  if (activeNode) {
    activeNode.classList.add("active");
  }

  // Toggle visible config inputs depending on type (PC vs Router)
  const gwGroup = document.getElementById("gateway-group");
  const routerGroup = document.getElementById("router-config-group");
  const ipGroup = document.getElementById("config-ip").parentElement;
  const configTitle = document.getElementById("config-device-title");

  if (devId === "R1") {
    configTitle.innerText = "Configurar Router-R1";
    gwGroup.style.display = "none";
    ipGroup.style.display = "none";
    routerGroup.style.display = "flex";
    
    // Populate router fields
    document.getElementById("config-r1-g0").value = devices.R1.g0;
    document.getElementById("config-r1-g1").value = devices.R1.g1;
    document.getElementById("config-r1-cidr").value = devices.R1.cidr;
    
    // Update DUA Calculator with R1's g0 interface IP
    updateBinaryCalculator(devices.R1.g0, devices.R1.cidr);
  } else {
    configTitle.innerText = `Configurar ${devices[devId].name}`;
    gwGroup.style.display = "flex";
    ipGroup.style.display = "flex";
    routerGroup.style.display = "none";

    // Populate PC fields
    document.getElementById("config-ip").value = devices[devId].ip;
    document.getElementById("config-cidr").value = devices[devId].cidr;
    document.getElementById("config-gw").value = devices[devId].gateway;
    
    // Update DUA Calculator
    updateBinaryCalculator(devices[devId].ip, devices[devId].cidr);
  }

  // Adjust cognitive load slightly to represent interaction
  cognitiveLoad = Math.min(100, cognitiveLoad + 5);
  updateLrsStats();

  // Log action to LRS
  logxAPIStatement(devId, "selected", `educational-device-${devId}`);
}

// Save inputs to current device state
function saveConfiguration() {
  const isRouter = (selectedDevice === "R1");
  
  if (isRouter) {
    devices.R1.g0 = document.getElementById("config-r1-g0").value.trim();
    devices.R1.g1 = document.getElementById("config-r1-g1").value.trim();
    devices.R1.cidr = parseInt(document.getElementById("config-r1-cidr").value);
    
    // Log to LRS
    logxAPIStatement("Router-R1", "configured", `Interfaces: g0/0=${devices.R1.g0}, g1/1=${devices.R1.g1} /${devices.R1.cidr}`);
    updateBinaryCalculator(devices.R1.g0, devices.R1.cidr);
  } else {
    devices[selectedDevice].ip = document.getElementById("config-ip").value.trim();
    devices[selectedDevice].cidr = parseInt(document.getElementById("config-cidr").value);
    devices[selectedDevice].gateway = document.getElementById("config-gw").value.trim();
    
    // Log to LRS
    logxAPIStatement(devices[selectedDevice].name, "configured", `IP: ${devices[selectedDevice].ip}/${devices[selectedDevice].cidr}, Gateway: ${devices[selectedDevice].gateway}`);
    updateBinaryCalculator(devices[selectedDevice].ip, devices[selectedDevice].cidr);
  }

  // Update badges
  updateDeviceBadges();
  
  // Show system message in MAIA
  addSystemMessage(`Configuración guardada en ${devices[selectedDevice].name}.`);

  // Relieve cognitive load (DUA scaffolding reduces effort)
  cognitiveLoad = Math.max(10, cognitiveLoad - 15);
  updateLrsStats();
}

// ==========================================================================
// 3. Subnet Math & Binary Conversion Engine (DUA Core)
// ==========================================================================

function ipToLong(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(isNaN)) return 0;
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function longToIp(long) {
  return [
    (long >>> 24) & 255,
    (long >>> 16) & 255,
    (long >>> 8) & 255,
    long & 255
  ].join('.');
}

// Generates subnet mask bit representation
function getSubnetDetails(ipStr, cidr) {
  const ipLong = ipToLong(ipStr);
  const maskLong = (~(2 ** (32 - cidr) - 1) >>> 0);
  const netLong = (ipLong & maskLong) >>> 0;
  const broadcastLong = (netLong | ~maskLong) >>> 0;
  
  const maxHosts = (32 - cidr) > 1 ? (2 ** (32 - cidr)) - 2 : 0;
  
  return {
    networkId: longToIp(netLong),
    broadcast: longToIp(broadcastLong),
    usableStart: longToIp(netLong + 1),
    usableEnd: longToIp(broadcastLong - 1),
    maxHosts: maxHosts,
    mask: longToIp(maskLong)
  };
}

// Update the bottom panel layout with split coloring of Network/Host bits
function updateBinaryCalculator(ipStr, cidr) {
  const octets = ipStr.split('.').map(Number);
  if (octets.length !== 4 || octets.some(isNaN)) return;
  
  // Compute overall details
  const details = getSubnetDetails(ipStr, cidr);
  
  document.getElementById("calc-net-id").innerText = details.networkId;
  document.getElementById("calc-hosts-range").innerText = details.maxHosts > 0 ? `${details.usableStart} - ${details.usableEnd}` : "N/A";
  document.getElementById("calc-broadcast").innerText = details.broadcast;
  document.getElementById("calc-max-hosts").innerText = details.maxHosts;

  // Render binary with colored bits
  let bitCounter = 0;
  for (let i = 1; i <= 4; i++) {
    const decVal = octets[i - 1];
    document.getElementById(`dec-o${i}`).innerText = decVal;
    
    // Construct 8 bits
    let binaryStr = decVal.toString(2).padStart(8, '0');
    let formattedBinHtml = "";
    
    for (let char of binaryStr) {
      bitCounter++;
      if (bitCounter <= cidr) {
        formattedBinHtml += `<span class="net-bit">${char}</span>`;
      } else {
        formattedBinHtml += `<span class="host-bit">${char}</span>`;
      }
    }
    
    document.getElementById(`bin-o${i}`).innerHTML = formattedBinHtml;
  }
}

// ==========================================================================
// 4. Inmersive Simulator & Packet Flow Animations (EVI Core)
// ==========================================================================

function triggerPingTest() {
  if (pingMode) return;
  
  if (selectedDevice === "R1") {
    addSystemMessage("El Router no puede iniciar un PING en este simulador de hosts. Selecciona PC-A, PC-B o PC-C.");
    return;
  }

  pingMode = true;
  addSystemMessage("Modo Ping Activo: Haz clic en el dispositivo destino en el mapa de red.");
  
  // Visual pulse on candidate targets
  document.querySelectorAll(".net-node").forEach(node => {
    if (node.id !== devices[selectedDevice].nodeId && node.id !== "node-sw1" && node.id !== "node-sw2") {
      node.classList.add("pulse-active");
    }
  });

  // Temporarily hook click handlers on nodes for destination selection
  const nodes = ["PCA", "PCB", "PCC"];
  nodes.forEach(id => {
    const element = document.getElementById(devices[id].nodeId);
    if (element) {
      // Store original onclick
      element.dataset.origClick = element.getAttribute("onclick");
      element.onclick = (e) => {
        e.stopPropagation();
        executePing(selectedDevice, id);
      };
    }
  });
}

function cancelPingMode() {
  pingMode = false;
  document.querySelectorAll(".net-node").forEach(node => {
    node.classList.remove("pulse-active");
    // Restore original click handler
    const orig = node.dataset.origClick;
    if (orig) {
      node.setAttribute("onclick", orig);
    }
  });
}

function executePing(srcId, destId) {
  cancelPingMode();
  
  const src = devices[srcId];
  const dest = devices[destId];
  
  addSystemMessage(`Enviando paquete ICMP desde ${src.name} hacia ${dest.name}...`);
  
  // Calculate path
  const pathCoordinates = calculateNetworkPath(srcId, destId);
  const success = validateSubnetCommunication(srcId, destId);

  // Trigger SVG packet animation
  animatePacket(pathCoordinates, success, () => {
    const alertSuccess = document.getElementById("success-alert");
    const alertFailure = document.getElementById("failure-alert");
    
    if (success.ok) {
      alertSuccess.style.display = "block";
      alertFailure.style.display = "none";
      setTimeout(() => alertSuccess.style.style = "none", 4000);
      
      addTutorMessage(`¡Ping Exitoso! El paquete ha llegado a ${dest.name}. La configuración de enrutamiento es óptima.`);
      
      // Update stats
      competencyScore = Math.min(100, competencyScore + 15);
      logxAPIStatement(src.name, "pinged", dest.name, "success");
    } else {
      alertSuccess.style.display = "none";
      alertFailure.innerText = `Error de Red: ${success.reason}`;
      alertFailure.style.display = "block";
      setTimeout(() => alertFailure.style.display = "none", 5000);
      
      addTutorMessage(`Fallo en el Ping. Motivo: ${success.reason}. ¿Podrías revisar el direccionamiento IP y las máscaras?`);
      
      competencyScore = Math.max(0, competencyScore - 5);
      logxAPIStatement(src.name, "pinged", dest.name, "failed: " + success.reason);
    }
    
    updateLrsStats();
  });
}

// Subnet verification logic (Calculates if paths exist and are valid)
function validateSubnetCommunication(srcId, destId) {
  const src = devices[srcId];
  const dest = devices[destId];
  
  const srcSub = getSubnetDetails(src.ip, src.cidr);
  const destSub = getSubnetDetails(dest.ip, dest.cidr);
  
  // Check if same subnet
  const srcNetId = srcSub.networkId;
  const destNetId = getSubnetDetails(dest.ip, src.cidr).networkId; // Destination calculated with source's mask
  
  const isSameSubnet = (srcNetId === destNetId && src.cidr === dest.cidr);
  
  if (isSameSubnet) {
    // Local Ping (through Switch only)
    // Check if duplicate IPs
    if (src.ip === dest.ip) {
      return { ok: false, reason: "Colisión de IP: Ambos dispositivos tienen la misma dirección IP." };
    }
    return { ok: true, pathType: "local" };
  } else {
    // Inter-subnet Ping (requires Router R1)
    
    // 1. Does the source have a gateway defined?
    if (!src.gateway) {
      return { ok: false, reason: `Falta Gateway en ${src.name}. No sabe cómo enrutar tráfico fuera de su subred.` };
    }
    
    // 2. Is the gateway in the same subnet as the source?
    const gwSubnet = getSubnetDetails(src.gateway, src.cidr);
    if (gwSubnet.networkId !== srcSub.networkId) {
      return { ok: false, reason: `Gateway de ${src.name} (${src.gateway}) no está en su misma subred (${srcSub.networkId}).` };
    }
    
    // 3. Is there a router interface assigned to this gateway IP?
    const routerHasG0 = (devices.R1.g0 === src.gateway);
    const routerHasG1 = (devices.R1.g1 === src.gateway);
    
    if (!routerHasG0 && !routerHasG1) {
      return { ok: false, reason: `La IP del Gateway (${src.gateway}) no coincide con ninguna interfaz activa del Router R1.` };
    }
    
    // Determine incoming router interface
    const inInterfaceCidr = devices.R1.cidr;
    
    // 4. Does the router know how to reach the destination subnet?
    // The router determines the destination interface. Let's see if dest IP belongs to any of R1's interface subnets.
    const r1g0Sub = getSubnetDetails(devices.R1.g0, devices.R1.cidr);
    const r1g1Sub = getSubnetDetails(devices.R1.g1, devices.R1.cidr);
    const destSubWithRouterMask = getSubnetDetails(dest.ip, devices.R1.cidr);
    
    let destInterface = null;
    if (r1g0Sub.networkId === destSubWithRouterMask.networkId) {
      destInterface = "g0";
    } else if (r1g1Sub.networkId === destSubWithRouterMask.networkId) {
      destInterface = "g1";
    }
    
    if (!destInterface) {
      return { ok: false, reason: `El Router R1 no tiene una ruta conectada a la subred de destino ${dest.ip}.` };
    }
    
    // 5. Does the destination device have a gateway configured?
    if (!dest.gateway) {
      return { ok: false, reason: `El destino ${dest.name} no tiene gateway configurado para responder el ping.` };
    }
    
    // 6. Does destination gateway match the router's interface IP on the destination subnet?
    const expectedDestGw = destInterface === "g0" ? devices.R1.g0 : devices.R1.g1;
    if (dest.gateway !== expectedDestGw) {
      return { ok: false, reason: `El gateway de ${dest.name} (${dest.gateway}) no coincide con la interfaz del router (${expectedDestGw}).` };
    }

    return { ok: true, pathType: "routed" };
  }
}

// Calculate the path coordinates list for the SVG animation
// Nodes: PCA (100,300), PCB (300,300), PCC (700,300), SW1 (200,160), SW2 (600,160), R1 (400,50)
function calculateNetworkPath(srcId, destId) {
  const coords = {
    PCA: { x: 100, y: 300 },
    PCB: { x: 300, y: 300 },
    PCC: { x: 700, y: 300 },
    SW1: { x: 200, y: 160 },
    SW2: { x: 600, y: 160 },
    R1: { x: 400, y: 50 }
  };

  // Determine path nodes sequence
  // If local PCA <-> PCB: PCA -> SW1 -> PCB
  // If remote PCA <-> PCC: PCA -> SW1 -> R1 -> SW2 -> PCC
  let path = [];
  
  if ((srcId === "PCA" && destId === "PCB") || (srcId === "PCB" && destId === "PCA")) {
    path = [coords[srcId], coords.SW1, coords[destId]];
  } else if (srcId === "PCA" && destId === "PCC") {
    path = [coords.PCA, coords.SW1, coords.R1, coords.SW2, coords.PCC];
  } else if (srcId === "PCB" && destId === "PCC") {
    path = [coords.PCB, coords.SW1, coords.R1, coords.SW2, coords.PCC];
  } else if (srcId === "PCC" && destId === "PCA") {
    path = [coords.PCC, coords.SW2, coords.R1, coords.SW1, coords.PCA];
  } else if (srcId === "PCC" && destId === "PCB") {
    path = [coords.PCC, coords.SW2, coords.R1, coords.SW1, coords.PCB];
  }
  
  return path;
}

// Animate a small dot along coordinates on SVG
function animatePacket(coords, validation, callback) {
  const packet = document.getElementById("sim-packet");
  const motion = document.getElementById("packet-motion");
  
  if (!packet || !motion || coords.length === 0) {
    if (callback) callback();
    return;
  }

  // Generate path string: e.g. "M 100 300 L 200 160 L 300 300"
  let pathD = `M ${coords[0].x} ${coords[0].y}`;
  
  // If validation fails, determine where the packet drops
  let pathLen = coords.length;
  if (!validation.ok) {
    // Drops at Router if routing issue, or at source if no gateway
    if (validation.reason.includes("Gateway") && validation.reason.includes("coincide")) {
      pathLen = 3; // drops at R1
    } else if (validation.reason.includes("Falta Gateway")) {
      pathLen = 1; // drops at PCA/PCB
    } else if (validation.reason.includes("Ruta")) {
      pathLen = 3; // drops at R1
    } else {
      pathLen = Math.max(1, coords.length - 1);
    }
  }

  for (let i = 1; i < pathLen; i++) {
    pathD += ` L ${coords[i].x} ${coords[i].y}`;
  }

  // Reset colors
  packet.setAttribute("class", "packet-dot");
  if (!validation.ok) {
    packet.classList.add("failed");
  }

  // Set motion path attributes
  motion.setAttribute("path", pathD);
  packet.style.display = "block";
  
  // Set duration based on path length
  motion.setAttribute("dur", `${pathLen * 0.6}s`);

  // Start animation
  motion.beginElement();

  // End event listener
  setTimeout(() => {
    if (!validation.ok) {
      // Simulate packet explosion/drop
      packet.setAttribute("r", "16");
      packet.style.opacity = "0.5";
      setTimeout(() => {
        packet.style.display = "none";
        packet.setAttribute("r", "8");
        packet.style.opacity = "1";
        if (callback) callback();
      }, 500);
    } else {
      packet.style.display = "none";
      if (callback) callback();
    }
  }, pathLen * 600);
}

// ==========================================================================
// 5. MAIA Adaptive Chat & Pedagogical Challenges (TPACK Aligned)
// ==========================================================================

function addTutorMessage(text) {
  const container = document.getElementById("chat-messages");
  const bubble = document.createElement("div");
  bubble.className = "chat-bubble tutor";
  bubble.innerHTML = `<div class="chat-bubble-title">MAIA</div>${text}`;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

function addSystemMessage(text) {
  const container = document.getElementById("chat-messages");
  const bubble = document.createElement("div");
  bubble.className = "chat-bubble system";
  bubble.innerHTML = `${text}`;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

function sendChatMessage() {
  const input = document.getElementById("chat-user-input");
  const text = input.value.trim();
  if (!text) return;
  
  // User bubble
  const container = document.getElementById("chat-messages");
  const bubble = document.createElement("div");
  bubble.className = "chat-bubble user";
  bubble.innerHTML = `<div class="chat-bubble-title">Estudiante</div>${text}`;
  container.appendChild(bubble);
  input.value = "";
  
  // Process with Mock AI (MAIA response)
  setTimeout(() => {
    processTutorAIResponse(text);
  }, 1000);
  
  container.scrollTop = container.scrollHeight;
}

function handleChatKey(event) {
  if (event.key === "Enter") {
    sendChatMessage();
  }
}

// Simple rule-based chatbot mimicking LLM responses
function processTutorAIResponse(query) {
  const q = query.toLowerCase();
  let response = "";
  
  if (q.includes("hola") || q.includes("buenos dias") || q.includes("buenas tardes")) {
    response = "¡Hola! Estoy monitoreando la topología de red de tu laboratorio virtual. ¿Tienes dudas sobre cómo configurar las IPs o las máscaras?";
  } else if (q.includes("mascara") || q.includes("mask")) {
    response = "La máscara de red (subnet mask) le dice a los dispositivos qué parte de la IP identifica la subred y qué parte a los hosts. En binario, los bits en '1' delimitan la red y los '0' los hosts. Revisa la calculadora DUA en la parte inferior para verlo en colores.";
  } else if (q.includes("gateway") || q.includes("puerta de enlace")) {
    response = "El gateway es la dirección IP del router que permite a los hosts comunicarse con otras subredes. Si el destino está en otra red, el host le envía el paquete a su gateway. ¡Asegúrate de que la IP del gateway del PC coincida con la IP del router en esa subred!";
  } else if (q.includes("cidr") || q.includes("prefijo")) {
    response = "El prefijo CIDR (como /25 o /27) representa la cantidad de bits asignados a la red. Por ejemplo, /25 usa 25 bits para red y 7 bits para host, dividiendo una red /24 en dos subredes de 126 hosts útiles cada una.";
  } else if (q.includes("ayuda") || q.includes("pista") || q.includes("reto")) {
    response = challenges[currentChallenge].hint;
  } else if (q.includes("espe")) {
    response = "¡Fuerzas Armadas ESPE! Estamos diseñando una topología dividida para el campus. Asegúrate de configurar g0/0 para la Subred 1 y g0/1 para la Subred 2.";
  } else if (q.includes("xapi") || q.includes("lrs")) {
    response = "El LRS (Learning Record Store) registra cada una de tus acciones bajo el estándar xAPI. Esto ayuda a medir tu nivel de competencia en tiempo real.";
  } else {
    response = "Interesante pregunta. Recuerda que para resolver el reto activo debes garantizar que el PING fluya correctamente entre PC-A y PC-C configurando las subredes y gateways en el panel central.";
  }
  
  addTutorMessage(response);
  
  // Increase telemetry metric
  cognitiveLoad = Math.min(100, cognitiveLoad + 2);
  updateLrsStats();
}

// Verify if the student successfully resolved the challenge
function verifyChallengeStatus() {
  const challenge = challenges[currentChallenge];
  const passed = challenge.verify();
  
  if (passed) {
    addSystemMessage(`[xAPI] Reto Completado por Estudiante. Actor="Estudiante #1" | Verb="completed" | Object="${challenge.title}"`);
    addTutorMessage(`¡Excelente trabajo! Has completado con éxito el <strong>${challenge.title}</strong>. La topología está perfectamente segmentada y el tráfico IP fluye según lo planeado.`);
    
    // Add points
    competencyScore = Math.min(100, competencyScore + 30);
    xapiCount++;
    
    // Advance challenge
    if (currentChallenge < Object.keys(challenges).length) {
      currentChallenge++;
      setTimeout(() => {
        loadChallenge(currentChallenge);
      }, 4000);
    } else {
      addTutorMessage("¡Felicidades! Has completado todos los retos de subnetting de este prototipo inmersivo. Eres un experto en direccionamiento IP y VLSM.");
    }
  } else {
    addTutorMessage(`Aún faltan ajustes para completar el ${challenge.title}. Recuerda: <br>${challenge.hint}`);
    cognitiveLoad = Math.min(100, cognitiveLoad + 5);
  }
  
  updateLrsStats();
}

function loadChallenge(num) {
  currentChallenge = num;
  const challenge = challenges[num];
  
  document.getElementById("challenge-text").innerHTML = `<strong>${challenge.title}</strong>: ${challenge.desc}`;
  addTutorMessage(`Se ha activado un nuevo desafío: <strong>${challenge.title}</strong>. ¡Acepta el reto!`);
  
  logxAPIStatement("Sistema", "loaded", `challenge-${num}`);
  updateLrsStats();
}

function loadNextChallenge() {
  if (currentChallenge < Object.keys(challenges).length) {
    loadChallenge(currentChallenge + 1);
  } else {
    loadChallenge(1); // loop back
  }
}

// ==========================================================================
// 6. LRS / xAPI Logging Telemetry
// ==========================================================================

function logxAPIStatement(actor, verb, object, result = "") {
  xapiCount++;
  
  const statement = {
    actor: {
      mbox: "mailto:estudiante@espe.edu.ec",
      name: "Estudiante ESPE"
    },
    verb: {
      id: `http://adlnet.gov/expapi/verbs/${verb}`,
      display: { "es-ES": verb }
    },
    object: {
      id: `http://espe.edu.ec/network-simulator/${object}`,
      definition: {
        name: { "es-ES": object }
      }
    },
    timestamp: new Date().toISOString()
  };

  if (result) {
    statement.result = { response: result };
  }

  // Print in console to simulate sending to Learning Record Store (Learning Locker/Ralph)
  console.log("xAPI Statement Sent to LRS:", statement);
  
  updateLrsStats();
}

function updateLrsStats() {
  document.getElementById("stat-competencia").innerText = `${competencyScore}%`;
  
  // Format cognitive load description
  let loadDesc = "Baja";
  if (cognitiveLoad > 75) loadDesc = "Muy Alta";
  else if (cognitiveLoad > 50) loadDesc = "Alta";
  else if (cognitiveLoad > 30) loadDesc = "Media";
  
  document.getElementById("stat-carga").innerText = `${loadDesc} (${cognitiveLoad}%)`;
  document.getElementById("stat-xapi").innerText = xapiCount;
}

// ==========================================================================
// 7. EVI 3D & VR Mockup Toggles
// ==========================================================================
let is3DMode = false;

function toggle3DMode() {
  is3DMode = !is3DMode;
  const stage = document.querySelector(".network-stage");
  const btn = document.getElementById("btn-toggle-3d");
  
  if (is3DMode) {
    stage.classList.add("evi-3d-active");
    btn.innerText = "Vista 2D Estándar";
    btn.style.background = "rgba(157, 78, 221, 0.15)";
    btn.style.borderColor = "var(--accent-purple)";
    btn.style.color = "var(--accent-purple)";
    addSystemMessage("EVI: Modo Holograma 3D activado. La topología se proyecta de forma isométrica.");
  } else {
    stage.classList.remove("evi-3d-active");
    btn.innerText = "Modo Holograma 3D";
    btn.style.background = "rgba(57, 255, 20, 0.15)";
    btn.style.borderColor = "var(--accent-green)";
    btn.style.color = "var(--accent-green)";
    addSystemMessage("EVI: Volviendo a la vista de diseño 2D.");
  }
}

function toggleVRMockup() {
  const modal = document.getElementById("vr-modal");
  if (modal.style.display === "none" || modal.style.display === "") {
    modal.style.display = "flex";
    logxAPIStatement("Estudiante", "opened", "vr-mockup-concept");
  } else {
    modal.style.display = "none";
  }
}
