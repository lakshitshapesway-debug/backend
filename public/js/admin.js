// Admin Panel JavaScript

const API_URL = 'http://localhost:3001/api';
let currentUser = null;

// Initialize
window.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadUserInfo();
    loadDashboard();
    loadPurchases();
    loadPayments();
    loadDeliveries();
    loadUsers();
});

function checkAuth() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    
    if (!token || !user || user.role !== 'admin') {
        window.location.href = '/index.html';
        return;
    }
    
    currentUser = user;
}

function loadUserInfo() {
    document.getElementById('adminName').textContent = currentUser.name;
}

function showSection(section) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
    
    document.getElementById(`${section}Section`).classList.add('active');
    event.target.classList.add('active');
    
    // Reload data when switching sections
    if (section === 'dashboard') loadDashboard();
    if (section === 'purchases') loadPurchases();
    if (section === 'payments') loadPayments();
    if (section === 'deliveries') loadDeliveries();
    if (section === 'users') loadUsers();
    if (section === 'kyc') loadKYCQueue();
}

async function loadDashboard() {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/admin/stats`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const stats = await response.json();
        
        document.getElementById('statUsers').textContent = stats.totalUsers;
        document.getElementById('statRevenue').textContent = `₹${stats.totalRevenue.toFixed(2)}`;
        document.getElementById('statPurchases').textContent = stats.totalPurchases;
        document.getElementById('statPending').textContent = stats.pendingPurchases;
        document.getElementById('statGold24k').textContent = `${stats.totalGold24k.toFixed(2)} g`;
        document.getElementById('statGold22k').textContent = `${stats.totalGold22k.toFixed(2)} g`;
        document.getElementById('statSilver').textContent = `${stats.totalSilver.toFixed(2)} g`;
        document.getElementById('statDeliveries').textContent = stats.deliveredPurchases;
    } catch (error) {
        console.error('Error loading dashboard:', error);
    }
}

async function loadPurchases() {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/admin/purchases`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const purchases = await response.json();
        
        // Get users for display
        const usersResponse = await fetch(`${API_URL}/admin/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const users = await usersResponse.json();
        const userMap = {};
        users.forEach(u => userMap[u.id] = u);
        
        const tbody = document.querySelector('#purchasesTable tbody');
        tbody.innerHTML = '';
        
            purchases.forEach(purchase => {
                const user = userMap[purchase.userId] || { name: 'Unknown', email: 'N/A' };
                const row = tbody.insertRow();
                const panDisplay = purchase.pan ? purchase.pan.substring(0, 2) + '****' + purchase.pan.substring(8) : 'N/A';
                const aadhaarDisplay = purchase.aadhaar ? purchase.aadhaar.substring(0, 4) + '****' + purchase.aadhaar.substring(8) : 'N/A';
                row.innerHTML = `
                    <td>${new Date(purchase.createdAt).toLocaleDateString()}</td>
                    <td>${user.name} (${user.email})</td>
                    <td>${purchase.type}</td>
                    <td>${purchase.purity}</td>
                    <td>${purchase.quantity} g</td>
                    <td>₹${purchase.pricePerGram.toFixed(2)}</td>
                    <td>₹${purchase.totalAmount.toFixed(2)}</td>
                    <td>
                        <small style="display: block;">PAN: ${panDisplay}</small>
                        <small style="display: block;">Aadhaar: ${aadhaarDisplay}</small>
                        ${purchase.kycVerified ? '<span class="status-badge status-completed" style="font-size: 0.75rem;">✅ Verified</span>' : ''}
                    </td>
                    <td><span class="status-badge status-${purchase.status}">${purchase.status}</span></td>
                    <td>
                        <select onchange="updatePurchaseStatus('${purchase.id}', this.value)" class="status-select">
                            <option value="pending" ${purchase.status === 'pending' ? 'selected' : ''}>Pending</option>
                            <option value="paid" ${purchase.status === 'paid' ? 'selected' : ''}>Paid</option>
                            <option value="delivered" ${purchase.status === 'delivered' ? 'selected' : ''}>Delivered</option>
                        </select>
                    </td>
                `;
            });
    } catch (error) {
        console.error('Error loading purchases:', error);
    }
}

async function updatePurchaseStatus(purchaseId, status) {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/admin/purchases/${purchaseId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage('Purchase status updated!', 'success');
            loadPurchases();
            loadDashboard();
        } else {
            showMessage(data.error || 'Failed to update status', 'error');
        }
    } catch (error) {
        showMessage('Network error. Please try again.', 'error');
    }
}

async function loadPayments() {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/admin/payments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const payments = await response.json();
        
        // Get users for display
        const usersResponse = await fetch(`${API_URL}/admin/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const users = await usersResponse.json();
        const userMap = {};
        users.forEach(u => userMap[u.id] = u);
        
        const tbody = document.querySelector('#paymentsTable tbody');
        tbody.innerHTML = '';
        
        payments.forEach(payment => {
            const user = userMap[payment.userId] || { name: 'Unknown' };
            const row = tbody.insertRow();
            row.innerHTML = `
                <td>${new Date(payment.createdAt).toLocaleDateString()}</td>
                <td>${user.name}</td>
                <td>${payment.purchaseId.substring(0, 8)}...</td>
                <td>₹${payment.amount.toFixed(2)}</td>
                <td><span class="status-badge status-${payment.status}">${payment.status}</span></td>
                <td>
                    <select onchange="updatePaymentStatus('${payment.id}', this.value)" class="status-select">
                        <option value="pending" ${payment.status === 'pending' ? 'selected' : ''}>Pending</option>
                        <option value="completed" ${payment.status === 'completed' ? 'selected' : ''}>Completed</option>
                    </select>
                </td>
            `;
        });
    } catch (error) {
        console.error('Error loading payments:', error);
    }
}

async function updatePaymentStatus(paymentId, status) {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/payments/${paymentId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage('Payment status updated!', 'success');
            loadPayments();
            loadDashboard();
        } else {
            showMessage(data.error || 'Failed to update status', 'error');
        }
    } catch (error) {
        showMessage('Network error. Please try again.', 'error');
    }
}

async function loadDeliveries() {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/admin/deliveries`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const deliveries = await response.json();
        
        // Get users for display
        const usersResponse = await fetch(`${API_URL}/admin/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const users = await usersResponse.json();
        const userMap = {};
        users.forEach(u => userMap[u.id] = u);
        
        const tbody = document.querySelector('#deliveriesTable tbody');
        tbody.innerHTML = '';
        
        deliveries.forEach(delivery => {
            const user = userMap[delivery.userId] || { name: 'Unknown' };
            const row = tbody.insertRow();
            row.innerHTML = `
                <td>${new Date(delivery.deliveredAt).toLocaleDateString()}</td>
                <td>${user.name}</td>
                <td>${delivery.type}</td>
                <td>${delivery.purity}</td>
                <td>${delivery.quantity} g</td>
            `;
        });
    } catch (error) {
        console.error('Error loading deliveries:', error);
    }
}

async function loadUsers() {
    try {
        console.log('🔍 Loading users for admin panel...');
        const token = localStorage.getItem('token');
        if (!token) {
            console.error('❌ No token found');
            return;
        }
        
        const response = await fetch(`${API_URL}/admin/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        console.log('📥 Admin users response status:', response.status);
        
        if (response.status === 403 || response.status === 401) {
            console.error('❌ Authentication failed:', response.status);
            const errorData = await response.json();
            console.error('Error details:', errorData);
            alert('Access denied. Please login as admin.');
            return;
        }
        
        if (!response.ok) {
            console.error('❌ Response not OK:', response.status, response.statusText);
            const errorData = await response.text();
            console.error('Error response:', errorData);
            return;
        }
        
        const users = await response.json();
        console.log(`✅ Received ${users.length} users from API`);
        console.log('Users data:', users);
        
        // Show all users (not just role='user') for admin to see everything
        const userList = users; // Remove filter to show all users including admin
        
        const tbody = document.querySelector('#usersTable tbody');
        if (!tbody) {
            console.error('❌ Table body not found');
            return;
        }
        
        tbody.innerHTML = '';
        
        if (userList.length === 0) {
            const row = tbody.insertRow();
            row.innerHTML = `<td colspan="8" class="text-center text-muted">No users found in database</td>`;
            console.log('⚠️ No users to display');
            return;
        }
        
        console.log(`📋 Displaying ${userList.length} users in table`);
        userList.forEach((user, index) => {
            const row = tbody.insertRow();
            const panDisplay = user.pan ? user.pan : 'Not provided';
            const aadhaarDisplay = user.aadhaar ? user.aadhaar : 'Not provided';
            
            row.innerHTML = `
                <td>${user.name}</td>
                <td>${user.email}</td>
                <td>${user.phone || '-'}</td>
                <td>${panDisplay}</td>
                <td>${aadhaarDisplay}</td>
                <td>
                    ${user.kycVerified ? 
                        '<span class="status-badge status-completed">✅ Verified</span>' : 
                        '<span class="status-badge status-pending">⏳ Pending</span>'
                    }
                </td>
                <td>${new Date(user.createdAt).toLocaleDateString()}</td>
                <td>
                    ${!user.kycVerified && user.pan && user.aadhaar ? 
                        `<button onclick="verifyKYC('${user.id}', true)" class="btn-primary btn-sm">✅ Verify</button>
                         <button onclick="verifyKYC('${user.id}', false)" class="btn-secondary btn-sm">❌ Reject</button>` : 
                        user.kycVerified ? 
                        '<span class="text-success">Verified</span>' : 
                        '<span class="text-muted">No KYC</span>'
                    }
                </td>
            `;
            console.log(`  ${index + 1}. ${user.name} (${user.email}) - Role: ${user.role}`);
        });
        
        console.log('✅ Users table populated successfully');
    } catch (error) {
        console.error('❌ Error loading users:', error);
        console.error('Error stack:', error.stack);
        alert('Failed to load users. Check console for details.');
    }
}

async function loadKYCQueue() {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/admin/kyc-queue`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const users = await response.json();
        
        const tbody = document.querySelector('#kycQueueTable tbody');
        tbody.innerHTML = '';
        
        if (users.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center">No pending KYC verifications</td>
                </tr>
            `;
            return;
        }
        
        users.forEach(user => {
            const row = tbody.insertRow();
            row.innerHTML = `
                <td>${user.name}</td>
                <td>${user.email}</td>
                <td>${user.phone}</td>
                <td><strong>${user.pan}</strong></td>
                <td><strong>${user.aadhaar}</strong></td>
                <td>${new Date(user.createdAt).toLocaleDateString()}</td>
                <td>
                    <button onclick="verifyKYC('${user.id}', true)" class="btn-primary btn-sm">✅ Verify</button>
                    <button onclick="verifyKYC('${user.id}', false)" class="btn-secondary btn-sm">❌ Reject</button>
                </td>
            `;
        });
    } catch (error) {
        console.error('Error loading KYC queue:', error);
        showMessage('Error loading KYC queue', 'error');
    }
}

async function verifyKYC(userId, verified) {
    if (!confirm(verified ? 
        'Are you sure you want to verify this user\'s KYC?' : 
        'Are you sure you want to reject this user\'s KYC?')) {
        return;
    }
    
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/admin/users/${userId}/verify-kyc`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ verified })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage(data.message, 'success');
            loadUsers();
            loadKYCQueue();
            loadDashboard();
        } else {
            showMessage(data.error || 'Failed to verify KYC', 'error');
        }
    } catch (error) {
        console.error('Error verifying KYC:', error);
        showMessage('Network error. Please try again.', 'error');
    }
}

function showMessage(message, type) {
    const messageEl = document.getElementById('message');
    messageEl.textContent = message;
    messageEl.className = `message ${type}`;
    setTimeout(() => {
        messageEl.className = 'message';
    }, 5000);
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/index.html';
}
