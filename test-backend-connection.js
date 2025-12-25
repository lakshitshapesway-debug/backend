// Test backend connection
const http = require('http');

console.log('Testing backend connection...\n');

// Test 1: Health check
const healthOptions = {
    hostname: 'localhost',
    port: 3001,
    path: '/api/health',
    method: 'GET',
};

console.log('1. Testing /api/health endpoint...');
const healthReq = http.request(healthOptions, (res) => {
    let data = '';
    res.on('data', (chunk) => {
        data += chunk;
    });
    res.on('end', () => {
        console.log(`   Status: ${res.statusCode}`);
        console.log(`   Response: ${data}`);
        if (res.statusCode === 200) {
            console.log('   ✅ Health check passed\n');
            testLogin();
        } else {
            console.log('   ❌ Health check failed\n');
        }
    });
});

healthReq.on('error', (error) => {
    console.error('   ❌ Error:', error.message);
    console.error('   Make sure the backend server is running on port 3001\n');
});

healthReq.end();

// Test 2: Login endpoint
function testLogin() {
    console.log('2. Testing /api/login endpoint...');
    const postData = JSON.stringify({
        email: 'test@test.com',
        password: 'test123'
    });

    const loginOptions = {
        hostname: 'localhost',
        port: 3001,
        path: '/api/login',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(postData)
        }
    };

    const loginReq = http.request(loginOptions, (res) => {
        let data = '';
        res.on('data', (chunk) => {
            data += chunk;
        });
        res.on('end', () => {
            console.log(`   Status: ${res.statusCode}`);
            console.log(`   Response: ${data.substring(0, 200)}`);
            if (res.statusCode === 200 || res.statusCode === 401) {
                console.log('   ✅ Login endpoint is accessible (401 is expected with wrong credentials)\n');
            } else {
                console.log('   ❌ Login endpoint returned unexpected status\n');
            }
        });
    });

    loginReq.on('error', (error) => {
        console.error('   ❌ Error:', error.message);
        console.error('   Make sure the backend server is running on port 3001\n');
    });

    loginReq.write(postData);
    loginReq.end();
}

