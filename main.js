// ====================
// CANVAS & GAME SETUP
// ====================
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const CANVAS_WIDTH = canvas.width;
const CANVAS_HEIGHT = canvas.height;
const FPS = 60;
const FRAME_TIME = 1000 / FPS;

let lastFrameTime = 0;
let selectedTowerType = null;

// ====================
// GAME STATE
// ====================
const gameState = {
    gold: 500,
    lives: 20,
    wave: 1,
    waveActive: false,
    gameOver: false,
    
    towers: [],
    enemies: [],
    projectiles: [],
    particles: [],
    
    enemiesSpawned: 0,
    enemiesToSpawn: 5,
    enemySpawnRate: 60, // frames between spawns
    enemySpawnCounter: 0,
};

// ====================
// PATH DEFINITION
// ====================
const WAYPOINTS = [
    { x: -50, y: 300 },
    { x: 150, y: 150 },
    { x: 350, y: 150 },
    { x: 500, y: 300 },
    { x: 650, y: 450 },
    { x: 900, y: 350 },
    { x: 1100, y: 200 },
    { x: 1300, y: 300 }
];

// ====================
// TOWER CONFIG
// ====================
const TOWER_CONFIG = {
    gun: {
        cost: 100,
        range: 120,
        fireRate: 60, // frames between shots
        damage: 10,
        color: '#4a7aaf',
        projectileSpeed: 6
    },
    freeze: {
        cost: 150,
        range: 140,
        fireRate: 40,
        damage: 0,
        slowEffect: 0.5, // 50% slow
        duration: 120, // frames
        color: '#5a9fcf',
        projectileSpeed: 4
    },
    laser: {
        cost: 200,
        range: 160,
        fireRate: 80,
        damage: 25,
        color: '#ff4444',
        projectileSpeed: 8
    }
};

// ====================
// CLASSES
// ====================
class Vector2 {
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }
    
    distance(other) {
        const dx = this.x - other.x;
        const dy = this.y - other.y;
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    add(other) {
        return new Vector2(this.x + other.x, this.y + other.y);
    }
    
    subtract(other) {
        return new Vector2(this.x - other.x, this.y - other.y);
    }
    
    scale(factor) {
        return new Vector2(this.x * factor, this.y * factor);
    }
    
    normalize() {
        const len = this.length();
        if (len === 0) return new Vector2(0, 0);
        return new Vector2(this.x / len, this.y / len);
    }
    
    length() {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }
}

class Enemy {
    constructor(startIdx = 0) {
        this.waypointIdx = startIdx;
        this.position = new Vector2(WAYPOINTS[startIdx].x, WAYPOINTS[startIdx].y);
        this.speed = 2;
        this.health = 30;
        this.maxHealth = 30;
        this.radius = 12;
        this.slowFactor = 1;
        this.slowTimer = 0;
        this.dead = false;
    }
    
    update() {
        // Update slow effect
        if (this.slowTimer > 0) {
            this.slowTimer--;
        } else {
            this.slowFactor = 1;
        }
        
        // Move along path
        if (this.waypointIdx < WAYPOINTS.length - 1) {
            const currentWaypoint = WAYPOINTS[this.waypointIdx];
            const nextWaypoint = WAYPOINTS[this.waypointIdx + 1];
            
            const target = new Vector2(nextWaypoint.x, nextWaypoint.y);
            const direction = target.subtract(this.position).normalize();
            
            const moveDistance = this.speed * this.slowFactor;
            this.position = this.position.add(direction.scale(moveDistance));
            
            // Check if reached next waypoint
            if (this.position.distance(target) < moveDistance + 5) {
                this.waypointIdx++;
            }
        } else if (!this.dead) {
            // Reached end of path
            this.dead = true;
            gameState.lives--;
        }
    }
    
    takeDamage(amount) {
        this.health -= amount;
        if (this.health <= 0) {
            this.dead = true;
            gameState.gold += 25; // Reward for kill
        }
    }
    
    applySlow(slowFactor, duration) {
        this.slowFactor = slowFactor;
        this.slowTimer = duration;
    }
    
    draw(ctx) {
        ctx.fillStyle = this.dead ? '#666' : '#ff6b6b';
        ctx.beginPath();
        ctx.arc(this.position.x, this.position.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        
        // Health bar
        ctx.fillStyle = '#ff6b6b';
        ctx.fillRect(this.position.x - this.radius, this.position.y - this.radius - 8, this.radius * 2, 4);
        ctx.fillStyle = '#4ade80';
        const healthPercent = this.health / this.maxHealth;
        ctx.fillRect(this.position.x - this.radius, this.position.y - this.radius - 8, this.radius * 2 * healthPercent, 4);
    }
}

class Tower {
    constructor(x, y, type) {
        this.position = new Vector2(x, y);
        this.type = type;
        this.config = TOWER_CONFIG[type];
        this.fireCounter = 0;
        this.radius = 20;
    }
    
    update() {
        this.fireCounter++;
        
        // Find target
        const target = this.findTarget();
        if (target && this.fireCounter >= this.config.fireRate) {
            this.fire(target);
            this.fireCounter = 0;
        }
    }
    
    findTarget() {
        for (const enemy of gameState.enemies) {
            if (!enemy.dead && this.position.distance(enemy.position) <= this.config.range) {
                return enemy;
            }
        }
        return null;
    }
    
    fire(target) {
        const direction = target.position.subtract(this.position).normalize();
        const projectile = new Projectile(
            this.position.x,
            this.position.y,
            direction.x * this.config.projectileSpeed,
            direction.y * this.config.projectileSpeed,
            this.type,
            this.config
        );
        gameState.projectiles.push(projectile);
    }
    
    draw(ctx) {
        // Range indicator
        ctx.strokeStyle = 'rgba(100, 150, 200, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(this.position.x, this.position.y, this.config.range, 0, Math.PI * 2);
        ctx.stroke();
        
        // Tower body
        ctx.fillStyle = this.config.color;
        ctx.fillRect(this.position.x - this.radius, this.position.y - this.radius, this.radius * 2, this.radius * 2);
        
        // Tower highlight
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(this.position.x - this.radius, this.position.y - this.radius, this.radius * 2, this.radius * 2);
    }
}

class Projectile {
    constructor(x, y, vx, vy, type, config) {
        this.position = new Vector2(x, y);
        this.velocity = new Vector2(vx, vy);
        this.type = type;
        this.config = config;
        this.lifetime = 300; // frames before despawn
        this.radius = 5;
    }
    
    update() {
        this.position = this.position.add(this.velocity);
        this.lifetime--;
        
        // Check collisions with enemies
        for (const enemy of gameState.enemies) {
            if (!enemy.dead && this.position.distance(enemy.position) < this.radius + enemy.radius) {
                this.hit(enemy);
                this.lifetime = 0;
                break;
            }
        }
    }
    
    hit(enemy) {
        if (this.type === 'gun' || this.type === 'laser') {
            enemy.takeDamage(this.config.damage);
        } else if (this.type === 'freeze') {
            enemy.applySlow(this.config.slowEffect, this.config.duration);
        }
    }
    
    draw(ctx) {
        ctx.fillStyle = this.config.color;
        ctx.beginPath();
        ctx.arc(this.position.x, this.position.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

// ====================
// GAME LOGIC
// ====================
function update() {
    if (gameState.gameOver) return;
    
    // Check game over conditions
    if (gameState.lives <= 0) {
        gameState.gameOver = true;
        console.log('Game Over!');
        return;
    }
    
    // Spawn enemies
    if (gameState.waveActive) {
        gameState.enemySpawnCounter++;
        if (gameState.enemySpawnCounter >= gameState.enemySpawnRate && gameState.enemiesSpawned < gameState.enemiesToSpawn) {
            gameState.enemies.push(new Enemy(0));
            gameState.enemiesSpawned++;
            gameState.enemySpawnCounter = 0;
        }
        
        // Check if wave is complete
        if (gameState.enemiesSpawned >= gameState.enemiesToSpawn && gameState.enemies.every(e => e.dead)) {
            endWave();
        }
    }
    
    // Update towers
    for (const tower of gameState.towers) {
        tower.update();
    }
    
    // Update enemies
    for (const enemy of gameState.enemies) {
        if (!enemy.dead) {
            enemy.update();
        }
    }
    
    // Update projectiles
    gameState.projectiles = gameState.projectiles.filter(p => p.lifetime > 0);
    for (const projectile of gameState.projectiles) {
        projectile.update();
    }
    
    // Clean up dead enemies
    gameState.enemies = gameState.enemies.filter(e => !e.dead || e.waypointIdx < WAYPOINTS.length - 1);
    
    updateUI();
}

function draw() {
    // Clear canvas
    ctx.fillStyle = '#333';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    
    // Draw path
    ctx.strokeStyle = '#555';
    ctx.lineWidth = 30;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(WAYPOINTS[0].x, WAYPOINTS[0].y);
    for (let i = 1; i < WAYPOINTS.length; i++) {
        ctx.lineTo(WAYPOINTS[i].x, WAYPOINTS[i].y);
    }
    ctx.stroke();
    
    // Draw towers
    for (const tower of gameState.towers) {
        tower.draw(ctx);
    }
    
    // Draw projectiles
    for (const projectile of gameState.projectiles) {
        projectile.draw(ctx);
    }
    
    // Draw enemies
    for (const enemy of gameState.enemies) {
        enemy.draw(ctx);
    }
    
    // Draw tower placement preview
    if (selectedTowerType) {
        const mousePos = canvas.getBoundingClientRect();
        if (canvas.lastMouseX !== undefined && canvas.lastMouseY !== undefined) {
            const config = TOWER_CONFIG[selectedTowerType];
            ctx.fillStyle = `rgba(${hexToRgb(config.color).join(', ')}, 0.3)`;
            ctx.fillRect(canvas.lastMouseX - 20, canvas.lastMouseY - 20, 40, 40);
            ctx.strokeStyle = config.color;
            ctx.lineWidth = 2;
            ctx.strokeRect(canvas.lastMouseX - 20, canvas.lastMouseY - 20, 40, 40);
        }
    }
}

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? [parseInt(result[1], 16), parseInt(result[2], 16), parseInt(result[3], 16)] : [0, 0, 0];
}

function gameLoop(currentTime) {
    if (currentTime - lastFrameTime >= FRAME_TIME) {
        update();
        draw();
        lastFrameTime = currentTime;
    }
    requestAnimationFrame(gameLoop);
}

function updateUI() {
    document.getElementById('gold-display').textContent = gameState.gold;
    document.getElementById('lives-display').textContent = gameState.lives;
    document.getElementById('wave-display').textContent = gameState.wave;
}

function startWave() {
    if (gameState.waveActive) return;
    gameState.waveActive = true;
    gameState.enemiesSpawned = 0;
    gameState.enemiesToSpawn = 5 + gameState.wave * 2;
    document.getElementById('wave-btn').disabled = true;
}

function endWave() {
    gameState.waveActive = false;
    gameState.wave++;
    gameState.gold += 100; // Wave completion bonus
    document.getElementById('wave-btn').disabled = false;
}

// ====================
// INPUT HANDLING
// ====================
canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    canvas.lastMouseX = e.clientX - rect.left;
    canvas.lastMouseY = e.clientY - rect.top;
});

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    if (selectedTowerType) {
        const config = TOWER_CONFIG[selectedTowerType];
        if (gameState.gold >= config.cost) {
            gameState.towers.push(new Tower(x, y, selectedTowerType));
            gameState.gold -= config.cost;
            updateUI();
        }
    }
});

document.querySelectorAll('.tower-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tower-btn').forEach(b => b.classList.remove('selected'));
        
        if (selectedTowerType === e.target.dataset.tower) {
            selectedTowerType = null;
        } else {
            selectedTowerType = e.target.dataset.tower;
            e.target.classList.add('selected');
        }
    });
});

document.getElementById('wave-btn').addEventListener('click', startWave);

// ====================
// START GAME
// ====================
updateUI();
requestAnimationFrame(gameLoop);
