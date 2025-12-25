// Authentication JavaScript

const API_URL = 'http://localhost:3001/api';

function showLogin() {
    document.getElementById('loginForm').classList.add('active');
    document.getElementById('registerForm').classList.remove('active');
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
}

function showRegister() {
    document.getElementById('registerForm').classList.add('active');
    document.getElementById('loginForm').classList.remove('active');
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    try {
        const response = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            
            if (data.user.role === 'admin') {
                window.location.href = '/admin.html';
            } else {
                window.location.href = '/dashboard.html';
            }
        } else {
            showMessage(data.error || 'Login failed', 'error');
        }
    } catch (error) {
        showMessage('Network error. Please try again.', 'error');
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const name = document.getElementById('registerName').value;
    const email = document.getElementById('registerEmail').value;
    const phone = document.getElementById('registerPhone').value;
    const pan = document.getElementById('registerPAN').value.toUpperCase().trim();
    const aadhaar = document.getElementById('registerAadhaar').value.trim();
    const password = document.getElementById('registerPassword').value;

    // Validate PAN
    if (!validatePAN(document.getElementById('registerPAN'))) {
        showMessage('Please enter a valid PAN card number', 'error');
        return;
    }

    // Validate Aadhaar
    if (!validateAadhaar(document.getElementById('registerAadhaar'))) {
        showMessage('Please enter a valid Aadhaar card number', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, phone, pan, aadhaar, password })
        });

        const data = await response.json();

        if (response.ok) {
            showMessage('Registration successful! Please login.', 'success');
            setTimeout(() => {
                showLogin();
                document.querySelector('.tab-btn').click();
            }, 2000);
        } else {
            showMessage(data.error || 'Registration failed', 'error');
        }
    } catch (error) {
        showMessage('Network error. Please try again.', 'error');
    }
}

// PAN Card Validation
function validatePAN(input) {
    const pan = input.value.toUpperCase().replace(/\s/g, '');
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    return pan.length === 10 && panRegex.test(pan);
}

// Aadhaar Card Validation
function validateAadhaar(input) {
    const aadhaar = input.value.replace(/\s/g, '');
    const aadhaarRegex = /^[2-9]{1}[0-9]{11}$/;
    return aadhaar.length === 12 && /^\d{12}$/.test(aadhaar) && aadhaarRegex.test(aadhaar);
}

function showMessage(message, type) {
    const messageEl = document.getElementById('authMessage');
    messageEl.textContent = message;
    messageEl.className = `message ${type}`;
    setTimeout(() => {
        messageEl.className = 'message';
    }, 5000);
}

// Forgot Password Functions
function showForgotPassword() {
    const modal = document.getElementById('forgotPasswordModal');
    const email = document.getElementById('loginEmail').value;
    if (email) {
        document.getElementById('forgotEmail').value = email;
    }
    modal.style.display = 'flex';
    document.getElementById('forgotStep1').style.display = 'block';
    document.getElementById('forgotStep2').style.display = 'none';
    document.getElementById('forgotPasswordMessage').className = 'message';
    document.getElementById('forgotPasswordMessage').textContent = '';
}

function closeForgotPassword() {
    const modal = document.getElementById('forgotPasswordModal');
    modal.style.display = 'none';
    document.getElementById('forgotEmail').value = '';
    document.getElementById('resetOTP').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('confirmPassword').value = '';
    document.getElementById('forgotStep1').style.display = 'block';
    document.getElementById('forgotStep2').style.display = 'none';
}

function backToForgotStep1() {
    document.getElementById('forgotStep1').style.display = 'block';
    document.getElementById('forgotStep2').style.display = 'none';
    document.getElementById('resetOTP').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('confirmPassword').value = '';
    document.getElementById('forgotPasswordMessage').className = 'message';
    document.getElementById('forgotPasswordMessage').textContent = '';
}

async function handleForgotPassword(e) {
    e.preventDefault();
    const email = document.getElementById('forgotEmail').value;
    const messageEl = document.getElementById('forgotPasswordMessage');

    try {
        const response = await fetch(`${API_URL}/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });

        const data = await response.json();

        if (response.ok) {
            messageEl.textContent = data.message || 'OTP sent successfully!';
            messageEl.className = 'message success';
            
            // In development, show OTP if available
            if (data.otp) {
                setTimeout(() => {
                    alert(`Development OTP: ${data.otp}`);
                }, 500);
            }
            
            // Move to step 2
            document.getElementById('forgotStep1').style.display = 'none';
            document.getElementById('forgotStep2').style.display = 'block';
        } else {
            messageEl.textContent = data.error || 'Failed to send OTP';
            messageEl.className = 'message error';
        }
    } catch (error) {
        messageEl.textContent = 'Network error. Please try again.';
        messageEl.className = 'message error';
    }
}

async function handleResetPassword(e) {
    e.preventDefault();
    const email = document.getElementById('forgotEmail').value;
    const otp = document.getElementById('resetOTP').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    const messageEl = document.getElementById('forgotPasswordMessage');

    if (newPassword.length < 6) {
        messageEl.textContent = 'Password must be at least 6 characters long';
        messageEl.className = 'message error';
        return;
    }

    if (newPassword !== confirmPassword) {
        messageEl.textContent = 'Passwords do not match';
        messageEl.className = 'message error';
        return;
    }

    try {
        const response = await fetch(`${API_URL}/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, otp, newPassword })
        });

        const data = await response.json();

        if (response.ok) {
            messageEl.textContent = data.message || 'Password reset successfully!';
            messageEl.className = 'message success';
            
            setTimeout(() => {
                closeForgotPassword();
                document.getElementById('loginEmail').value = email;
                showMessage('Password reset successfully! Please login.', 'success');
            }, 1500);
        } else {
            messageEl.textContent = data.error || 'Failed to reset password';
            messageEl.className = 'message error';
        }
    } catch (error) {
        messageEl.textContent = 'Network error. Please try again.';
        messageEl.className = 'message error';
    }
}

// Close modal when clicking outside
window.onclick = function(event) {
    const modal = document.getElementById('forgotPasswordModal');
    if (event.target === modal) {
        closeForgotPassword();
    }
}

// Check if already logged in
window.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    
    if (token && user) {
        if (user.role === 'admin') {
            window.location.href = '/admin.html';
        } else {
            window.location.href = '/dashboard.html';
        }
    }
});
