// User Dashboard JavaScript

const API_URL = 'http://localhost:3001/api';
let currentUser = null;
let currentPurchaseId = null;
let userKYC = {
    hasKYC: false,
    kycVerified: false,
    hasPAN: false,
    hasAadhaar: false
};

// Initialize
window.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadUserInfo();
    loadPrices();
    loadPortfolio();
    loadPayments();
    loadDeliveries();
    loadProfile();
});

function checkAuth() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    
    if (!token || !user || user.role !== 'user') {
        window.location.href = '/index.html';
        return;
    }
    
    currentUser = user;
}

function loadUserInfo() {
    document.getElementById('userName').textContent = currentUser.name;
}

async function loadProfile() {
    try {
        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = '/index.html';
            return;
        }
        
        const response = await fetch(`${API_URL}/user`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (response.status === 403 || response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/index.html';
            return;
        }
        
        if (response.ok) {
            const user = await response.json();
            
            // Store user KYC status
            userKYC = {
                hasKYC: user.hasKYC || false,
                kycVerified: user.kycVerified || false,
                hasPAN: user.hasPAN || false,
                hasAadhaar: user.hasAadhaar || false
            };
            
            // Update KYC fields visibility in purchase form
            updatePurchaseKYCFields();
            
            document.getElementById('profileName').textContent = user.name;
            document.getElementById('profileEmail').textContent = user.email;
            document.getElementById('profilePhone').textContent = user.phone || 'Not provided';
            
            // Show masked KYC for security
            if (user.pan) {
                document.getElementById('profilePAN').textContent = user.pan;
            } else {
                document.getElementById('profilePAN').textContent = 'Not provided';
            }
            
            if (user.aadhaar) {
                document.getElementById('profileAadhaar').textContent = user.aadhaar;
            } else {
                document.getElementById('profileAadhaar').textContent = 'Not provided';
            }
            
            const kycStatus = document.getElementById('profileKYCStatus');
            if (user.kycVerified) {
                kycStatus.textContent = '✅ Verified';
                kycStatus.className = 'status-badge status-completed';
            } else {
                kycStatus.textContent = '⏳ Pending Verification';
                kycStatus.className = 'status-badge status-pending';
            }

            // Show/hide Complete KYC button
            const completeKYCBtn = document.getElementById('completeKYCBtn');
            if (completeKYCBtn) {
                if (!user.pan || !user.aadhaar || !user.kycVerified) {
                    completeKYCBtn.style.display = 'block';
                    completeKYCBtn.textContent = (!user.pan || !user.aadhaar) ? 'Complete KYC' : 'Update KYC';
                } else {
                    completeKYCBtn.style.display = 'none';
                }
            }
        }
    } catch (error) {
        console.error('Error loading profile:', error);
    }
}

function openKYCModal() {
    document.getElementById('kycModal').style.display = 'flex';
    // Pre-fill if user already has KYC
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    if (user && user.pan) {
        document.getElementById('kycPAN').value = user.pan;
    }
    if (user && user.aadhaar) {
        document.getElementById('kycAadhaar').value = user.aadhaar;
    }
}

function closeKYCModal() {
    document.getElementById('kycModal').style.display = 'none';
    document.getElementById('kycPAN').value = '';
    document.getElementById('kycAadhaar').value = '';
    document.getElementById('kycPanError').style.display = 'none';
    document.getElementById('kycAadhaarError').style.display = 'none';
}

function validateKYCPAN(input) {
    const pan = input.value.toUpperCase().replace(/\s/g, '');
    input.value = pan;
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const errorEl = document.getElementById('kycPanError');
    
    if (pan.length === 10) {
        if (panRegex.test(pan)) {
            errorEl.style.display = 'none';
            input.style.borderColor = '#28a745';
            return true;
        } else {
            errorEl.textContent = 'Invalid PAN format. Use: ABCDE1234F';
            errorEl.style.display = 'block';
            input.style.borderColor = '#dc3545';
            return false;
        }
    } else if (pan.length > 0) {
        errorEl.textContent = 'PAN must be 10 characters';
        errorEl.style.display = 'block';
        input.style.borderColor = '#dc3545';
        return false;
    } else {
        errorEl.style.display = 'none';
        input.style.borderColor = '#e0e0e0';
        return false;
    }
}

function validateKYCAadhaar(input) {
    const aadhaar = input.value.replace(/\s/g, '');
    input.value = aadhaar;
    const aadhaarRegex = /^[2-9]{1}[0-9]{11}$/;
    const errorEl = document.getElementById('kycAadhaarError');
    
    if (aadhaar.length === 12) {
        if (/^\d{12}$/.test(aadhaar)) {
            if (aadhaarRegex.test(aadhaar)) {
                errorEl.style.display = 'none';
                input.style.borderColor = '#28a745';
                return true;
            } else {
                errorEl.textContent = 'Aadhaar cannot start with 0 or 1';
                errorEl.style.display = 'block';
                input.style.borderColor = '#dc3545';
                return false;
            }
        } else {
            errorEl.textContent = 'Aadhaar must contain only digits';
            errorEl.style.display = 'block';
            input.style.borderColor = '#dc3545';
            return false;
        }
    } else if (aadhaar.length > 0) {
        errorEl.textContent = 'Aadhaar must be 12 digits';
        errorEl.style.display = 'block';
        input.style.borderColor = '#dc3545';
        return false;
    } else {
        errorEl.style.display = 'none';
        input.style.borderColor = '#e0e0e0';
        return false;
    }
}

async function submitKYC(event) {
    event.preventDefault();
    
    const pan = document.getElementById('kycPAN').value.trim();
    const aadhaar = document.getElementById('kycAadhaar').value.trim();
    
    // Validate
    if (!validateKYCPAN(document.getElementById('kycPAN'))) {
        showMessage('Please enter a valid PAN card number', 'error');
        return;
    }
    
    if (!validateKYCAadhaar(document.getElementById('kycAadhaar'))) {
        showMessage('Please enter a valid Aadhaar card number', 'error');
        return;
    }
    
    try {
        const token = localStorage.getItem('token');
        const submitBtn = document.getElementById('submitKYCBtn');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';
        
        const response = await fetch(`${API_URL}/user/kyc`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ pan, aadhaar })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage(data.message || 'KYC documents submitted successfully!', 'success');
            closeKYCModal();
            loadProfile();
            // Update user in localStorage
            const userResponse = await fetch(`${API_URL}/user`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (userResponse.ok) {
                const updatedUser = await userResponse.json();
                localStorage.setItem('user', JSON.stringify(updatedUser));
            }
        } else {
            showMessage(data.error || 'Failed to submit KYC documents', 'error');
        }
    } catch (error) {
        console.error('Error submitting KYC:', error);
        showMessage('Network error. Please try again.', 'error');
    } finally {
        const submitBtn = document.getElementById('submitKYCBtn');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit KYC';
    }
}

function showSection(section) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
    
    document.getElementById(`${section}Section`).classList.add('active');
    event.target.classList.add('active');
}

async function loadPrices() {
    try {
        const response = await fetch(`${API_URL}/prices`);
        const prices = await response.json();
        
        // Format prices with Indian number formatting
        const formatPrice = (price) => {
            return `₹${price.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
        };
        
        document.getElementById('price24k').textContent = formatPrice(prices.gold24k);
        document.getElementById('price22k').textContent = formatPrice(prices.gold22k);
        document.getElementById('priceSilver').textContent = formatPrice(prices.silver);
        
        // Store prices for calculation
        window.currentPrices = prices;
        
        // Auto-refresh prices every 30 seconds
        if (!window.priceRefreshInterval) {
            window.priceRefreshInterval = setInterval(loadPrices, 30000);
        }
    } catch (error) {
        console.error('Error loading prices:', error);
    }
}

function updatePurityOptions() {
    const type = document.getElementById('purchaseType').value;
    const puritySelect = document.getElementById('purchasePurity');
    puritySelect.innerHTML = '<option value="">Select Purity</option>';
    
    if (type === 'gold') {
        puritySelect.innerHTML += '<option value="24k">24K (99.9% Pure)</option>';
        puritySelect.innerHTML += '<option value="22k">22K (91.6% Pure)</option>';
    } else if (type === 'silver') {
        puritySelect.innerHTML += '<option value="999">999 (99.9% Pure)</option>';
    }
}

function calculateTotal() {
    const type = document.getElementById('purchaseType').value;
    const purity = document.getElementById('purchasePurity').value;
    const quantity = parseFloat(document.getElementById('purchaseQuantity').value) || 0;
    
    if (!window.currentPrices) {
        loadPrices();
        setTimeout(calculateTotal, 1000);
        return;
    }
    
    let pricePerGram = 0;
    if (type === 'gold') {
        if (purity === '24k') {
            pricePerGram = window.currentPrices.gold24k;
        } else if (purity === '22k') {
            pricePerGram = window.currentPrices.gold22k;
        }
    } else if (type === 'silver') {
        pricePerGram = window.currentPrices.silver;
    }
    
    const total = (pricePerGram * quantity).toFixed(2);
    document.getElementById('purchaseTotal').value = total;
    
    // Update display with formatted amount
    const totalDisplay = document.getElementById('purchaseTotalDisplay');
    if (totalDisplay) {
        totalDisplay.textContent = `₹${parseFloat(total).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    }
}

// Update purchase KYC fields visibility
function updatePurchaseKYCFields() {
    const kycRequiredSection = document.getElementById('kycRequiredSection');
    const kycVerifiedMessage = document.getElementById('kycVerifiedMessage');
    const panInput = document.getElementById('purchasePAN');
    const aadhaarInput = document.getElementById('purchaseAadhaar');
    
    if (userKYC.hasKYC) {
        // User has stored KYC (verified or not), hide the fields and show message
        if (kycRequiredSection) {
            kycRequiredSection.style.display = 'none';
        }
        if (kycVerifiedMessage) {
            kycVerifiedMessage.style.display = 'block';
            // Update message based on verification status
            if (userKYC.kycVerified) {
                kycVerifiedMessage.innerHTML = `
                    <h3 style="margin-bottom: 10px; color: #155724;">✅ KYC Verified</h3>
                    <p style="color: #155724; margin: 0;">Your KYC documents are verified. You can proceed with the purchase.</p>
                `;
                kycVerifiedMessage.style.background = '#d4edda';
                kycVerifiedMessage.style.borderLeft = '4px solid #28a745';
            } else {
                kycVerifiedMessage.innerHTML = `
                    <h3 style="margin-bottom: 10px; color: #004085;">📋 KYC On File</h3>
                    <p style="color: #004085; margin: 0;">Your KYC documents are on file and will be used for this purchase. Admin verification is pending.</p>
                `;
                kycVerifiedMessage.style.background = '#d1ecf1';
                kycVerifiedMessage.style.borderLeft = '4px solid #17a2b8';
            }
        }
        // Remove required attribute
        if (panInput) panInput.required = false;
        if (aadhaarInput) aadhaarInput.required = false;
    } else {
        // User doesn't have stored KYC, show the fields
        if (kycRequiredSection) {
            kycRequiredSection.style.display = 'block';
        }
        if (kycVerifiedMessage) {
            kycVerifiedMessage.style.display = 'none';
        }
        // Make PAN and Aadhaar required
        if (panInput) panInput.required = true;
        if (aadhaarInput) aadhaarInput.required = true;
    }
}

async function handlePurchase(e) {
    e.preventDefault();
    
    const type = document.getElementById('purchaseType').value;
    const purity = document.getElementById('purchasePurity').value;
    const quantity = parseFloat(document.getElementById('purchaseQuantity').value);
    
    // Get correct price per gram from prices (not calculated from total)
    let pricePerGram = 0;
    if (type === 'gold') {
        if (purity === '24k') {
            pricePerGram = window.currentPrices.gold24k;
        } else if (purity === '22k') {
            pricePerGram = window.currentPrices.gold22k;
        }
    } else if (type === 'silver') {
        pricePerGram = window.currentPrices.silver;
    }
    
    // Round to 2 decimal places for precision
    pricePerGram = Math.round(pricePerGram * 100) / 100;
    const totalAmount = Math.round(parseFloat(document.getElementById('purchaseTotal').value) * 100) / 100;
    
    // Only validate and get KYC if user doesn't have stored KYC
    let pan = null;
    let aadhaar = null;
    
    if (!userKYC.hasKYC) {
        // Validate KYC documents
        pan = document.getElementById('purchasePAN').value.toUpperCase().trim();
        aadhaar = document.getElementById('purchaseAadhaar').value.trim();
        
        // Validate PAN
        const panInput = document.getElementById('purchasePAN');
        if (!validatePurchasePAN(panInput)) {
            showMessage('Please enter a valid PAN card number', 'error');
            panInput.focus();
            return;
        }
        
        // Validate Aadhaar
        const aadhaarInput = document.getElementById('purchaseAadhaar');
        if (!validatePurchaseAadhaar(aadhaarInput)) {
            showMessage('Please enter a valid Aadhaar card number', 'error');
            aadhaarInput.focus();
            return;
        }
    }
    
    try {
        const token = localStorage.getItem('token');
        const purchaseData = { 
            type, 
            purity, 
            quantity, 
            pricePerGram, 
            totalAmount
        };
        
        // Only include PAN/Aadhaar if user doesn't have stored KYC
        // If user has stored KYC, backend will use it automatically
        if (!userKYC.hasKYC) {
            purchaseData.pan = pan;
            purchaseData.aadhaar = aadhaar;
        }
        
        const response = await fetch(`${API_URL}/purchases`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(purchaseData)
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage('Purchase created successfully!', 'success');
            e.target.reset();
            document.getElementById('purchaseTotal').value = '';
            document.getElementById('purchaseTotalDisplay').textContent = '';
            
            // Reload user profile to update KYC status if it was saved
            loadProfile();
            loadPortfolio();
            loadPayments();
        } else {
            // Handle authentication errors
            if (response.status === 403 || response.status === 401) {
                showMessage('Session expired. Please login again.', 'error');
                setTimeout(() => {
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                    window.location.href = '/index.html';
                }, 2000);
            } else {
                showMessage(data.error || 'Purchase failed', 'error');
            }
        }
    } catch (error) {
        showMessage('Network error. Please try again.', 'error');
    }
}

// Validation functions
function validatePurchasePAN(input) {
    const pan = input.value.toUpperCase().replace(/\s/g, '');
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    return pan.length === 10 && panRegex.test(pan);
}

function validatePurchaseAadhaar(input) {
    const aadhaar = input.value.replace(/\s/g, '');
    const aadhaarRegex = /^[2-9]{1}[0-9]{11}$/;
    return aadhaar.length === 12 && /^\d{12}$/.test(aadhaar) && aadhaarRegex.test(aadhaar);
}

async function loadPortfolio() {
    try {
        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = '/index.html';
            return;
        }
        
        const response = await fetch(`${API_URL}/purchases`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (response.status === 403 || response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/index.html';
            return;
        }
        
        const purchases = await response.json();
        
        // Calculate totals - include both "paid" and "delivered" purchases (user owns these)
        let gold24kTotal = 0;
        let gold22kTotal = 0;
        let silverTotal = 0;
        
        purchases.forEach(p => {
            if (p.status === 'paid' || p.status === 'delivered') {
                if (p.type === 'gold' && p.purity === '24k') gold24kTotal += p.quantity;
                if (p.type === 'gold' && p.purity === '22k') gold22kTotal += p.quantity;
                if (p.type === 'silver') silverTotal += p.quantity;
            }
        });
        
        document.getElementById('gold24kTotal').textContent = `${gold24kTotal.toFixed(2)} g`;
        document.getElementById('gold22kTotal').textContent = `${gold22kTotal.toFixed(2)} g`;
        document.getElementById('silverTotal').textContent = `${silverTotal.toFixed(2)} g`;
        
        // Calculate current value if prices are available
        if (window.currentPrices) {
            const gold24kValue = gold24kTotal * window.currentPrices.gold24k;
            const gold22kValue = gold22kTotal * window.currentPrices.gold22k;
            const silverValue = silverTotal * window.currentPrices.silver;
            
            document.getElementById('gold24kValue').textContent = `₹${gold24kValue.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
            document.getElementById('gold22kValue').textContent = `₹${gold22kValue.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
            document.getElementById('silverValue').textContent = `₹${silverValue.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        }
        
        // Populate table
        const tbody = document.querySelector('#portfolioTable tbody');
        tbody.innerHTML = '';
        
        purchases.forEach(purchase => {
            const row = tbody.insertRow();
            row.innerHTML = `
                <td>${new Date(purchase.createdAt).toLocaleDateString()}</td>
                <td>${purchase.type}</td>
                <td>${purchase.purity}</td>
                <td>${purchase.quantity} g</td>
                <td>₹${purchase.pricePerGram.toFixed(2)}</td>
                <td>₹${purchase.totalAmount.toFixed(2)}</td>
                <td><span class="status-badge status-${purchase.status}">${purchase.status}</span></td>
            `;
        });
    } catch (error) {
        console.error('Error loading portfolio:', error);
    }
}

async function loadPayments() {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/payments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const payments = await response.json();
        
        const tbody = document.querySelector('#paymentsTable tbody');
        tbody.innerHTML = '';
        
        payments.forEach(payment => {
            const row = tbody.insertRow();
            row.innerHTML = `
                <td>${new Date(payment.createdAt).toLocaleDateString()}</td>
                <td>${payment.purchaseId.substring(0, 8)}...</td>
                <td>₹${payment.amount.toFixed(2)}</td>
                <td><span class="status-badge status-${payment.status}">${payment.status}</span></td>
                <td>
                    ${payment.status === 'pending' ? 
                        `<button onclick="markPaymentComplete('${payment.id}')" class="btn-secondary">Mark Paid</button>` : 
                        'Completed'
                    }
                </td>
            `;
        });
    } catch (error) {
        console.error('Error loading payments:', error);
    }
}

async function markPaymentComplete(paymentId) {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/payments/${paymentId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status: 'completed' })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage('Payment marked as completed!', 'success');
            loadPayments();
            loadPortfolio();
        } else {
            showMessage(data.error || 'Failed to update payment', 'error');
        }
    } catch (error) {
        showMessage('Network error. Please try again.', 'error');
    }
}

async function loadDeliveries() {
    try {
        const token = localStorage.getItem('token');
        
        // Get deliveries (already delivered)
        const deliveriesResponse = await fetch(`${API_URL}/deliveries`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const deliveries = await deliveriesResponse.json();
        
        // Get purchases to show pending deliveries
        const purchasesResponse = await fetch(`${API_URL}/purchases`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const purchases = await purchasesResponse.json();
        const paidPurchases = purchases.filter(p => p.status === 'paid');
        
        // Show pending deliveries (ready for pickup)
        const tbody = document.querySelector('#deliveriesTable tbody');
        tbody.innerHTML = '';
        
        if (paidPurchases.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 20px; color: #666;">No items ready for delivery. Complete payment first.</td></tr>';
        } else {
            paidPurchases.forEach(purchase => {
                const row = tbody.insertRow();
                row.innerHTML = `
                    <td>${new Date(purchase.createdAt).toLocaleDateString()}</td>
                    <td><strong>${purchase.type.charAt(0).toUpperCase() + purchase.type.slice(1)}</strong></td>
                    <td>${purchase.purity.toUpperCase()}</td>
                    <td><strong>${purchase.quantity} g</strong></td>
                    <td>₹${purchase.totalAmount.toFixed(2)}</td>
                    <td><span class="status-badge status-paid">✅ Ready for Pickup</span></td>
                    <td>
                        <button onclick="initiateDelivery('${purchase.id}')" class="btn-primary" style="padding: 8px 20px;">
                            📦 Get Delivery
                        </button>
                    </td>
                `;
            });
        }
        
        // Show delivered items in separate table
        const deliveredTbody = document.querySelector('#deliveredTable tbody');
        deliveredTbody.innerHTML = '';
        
        if (deliveries.length === 0) {
            deliveredTbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px; color: #666;">No deliveries yet.</td></tr>';
        } else {
            deliveries.forEach(delivery => {
                const row = deliveredTbody.insertRow();
                row.innerHTML = `
                    <td>${new Date(delivery.deliveredAt).toLocaleDateString()}</td>
                    <td><strong>${delivery.type.charAt(0).toUpperCase() + delivery.type.slice(1)}</strong></td>
                    <td>${delivery.purity.toUpperCase()}</td>
                    <td><strong>${delivery.quantity} g</strong></td>
                    <td><span class="status-badge status-delivered">✅ Delivered</span></td>
                `;
            });
        }
    } catch (error) {
        console.error('Error loading deliveries:', error);
        showMessage('Error loading deliveries. Please try again.', 'error');
    }
}

async function initiateDelivery(purchaseId) {
    try {
        // Show loading
        showMessage('Generating OTP...', 'loading');
        
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/delivery/otp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ purchaseId })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            currentPurchaseId = purchaseId;
            
            // Show OTP in modal (for testing - remove in production)
            document.getElementById('otpValue').textContent = data.otp;
            document.getElementById('otpInput').value = ''; // Clear input
            document.getElementById('otpInput').focus();
            
            // Show modal
            document.getElementById('otpModal').classList.add('active');
            
            showMessage('OTP generated! Check your phone/email. (For testing, OTP is shown in modal)', 'success');
        } else {
            showMessage(data.error || 'Failed to generate OTP. Make sure payment is completed.', 'error');
        }
    } catch (error) {
        console.error('Error initiating delivery:', error);
        showMessage('Network error. Please check your connection and try again.', 'error');
    }
}

function closeOTPModal() {
    document.getElementById('otpModal').classList.remove('active');
    document.getElementById('otpInput').value = '';
    document.getElementById('otpValue').textContent = '';
    currentPurchaseId = null;
}

// Close modal when clicking outside
window.onclick = function(event) {
    const modal = document.getElementById('otpModal');
    if (event.target === modal) {
        closeOTPModal();
    }
}

async function verifyOTP(e) {
    e.preventDefault();
    const otp = document.getElementById('otpInput').value.trim();
    
    if (!currentPurchaseId) {
        showMessage('No purchase selected', 'error');
        return;
    }
    
    if (otp.length !== 6 || !/^\d+$/.test(otp)) {
        showMessage('Please enter a valid 6-digit OTP', 'error');
        return;
    }
    
    try {
        showMessage('Verifying OTP...', 'loading');
        
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_URL}/delivery/verify`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ purchaseId: currentPurchaseId, otp })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage('✅ Delivery completed successfully! Your gold/silver has been delivered.', 'success');
            closeOTPModal();
            
            // Reload data
            setTimeout(() => {
                loadDeliveries();
                loadPortfolio();
            }, 500);
        } else {
            showMessage(data.error || 'Invalid OTP. Please check and try again.', 'error');
            // Clear OTP input on error
            document.getElementById('otpInput').value = '';
            document.getElementById('otpInput').focus();
        }
    } catch (error) {
        console.error('Error verifying OTP:', error);
        showMessage('Network error. Please check your connection and try again.', 'error');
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
