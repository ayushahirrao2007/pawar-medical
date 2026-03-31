import { initializeApp } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-app.js";
import { getFirestore, collection, addDoc, setDoc, doc, serverTimestamp, onSnapshot, deleteDoc, updateDoc, increment, getDocs, Timestamp } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyBoFjwbqO6YgEff7TaeDoYKpxNaBrCx-i0",
    authDomain: "pawar-medical.firebaseapp.com",
    projectId: "pawar-medical",
    appId: "1:264220081673:web:0bf7a4587be022d4ae82d8"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// --- Authentication Guard ---
onAuthStateChanged(auth, (user) => {
    if (!user) {
        window.location.href = 'admin-login.html';
    } else {
        // Automatically hide the screen loader or enable app if blocked
        document.body.style.display = 'block';
    }
});

window.adminLogout = () => {
    signOut(auth).then(() => {
        window.location.href = 'admin-login.html';
    }).catch((error) => {
        console.error("Logout error:", error);
    });
};

// --- Migration: Guarded against full fetch ---
(async () => {
    try {
        // Limit the migration check or disable it completely to prevent massive reads
        const qCheck = await getDocs(query(collection(db, "medicines"), limit(20)));
        qCheck.forEach((d) => {
            if (d.data().stock === undefined) {
                updateDoc(doc(db, "medicines", d.id), { stock: 0 });
            }
        });
    } catch (e) {
        console.error("Migration check failed", e);
    }
})();



let medicines = [];
let currentEditId = null;

const medicinesTableBody = document.getElementById('medicinesTableBody');
const pricesTableBody = document.getElementById('pricesTableBody');
const inventoryTableBody = document.getElementById('inventoryTableBody');
const addMedicineForm = document.getElementById('addMedicineForm');
const saveAllPricesBtn = document.getElementById('saveAllPricesBtn');

// --- Real-time Data Listeners ---

// Listen for Medicines Updates (Limited query to prevent overfetching)
import { query as fsQuery, limit as fsLimit } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js";

const limitQuery = fsQuery(collection(db, "medicines"), fsLimit(50));

onSnapshot(limitQuery, (snapshot) => {
    medicines = [];
    medicinesTableBody.innerHTML = '';
    pricesTableBody.innerHTML = '';
    inventoryTableBody.innerHTML = '';

    let totalMedicines = 0;

    // Dashboard Counters
    let dashLowStock = 0;
    let dashOutOfStock = 0;

    // Inventory Control Counters
    let invCritical = 0;
    let invLow = 0;
    let invHealthy = 0;

    snapshot.forEach((doc) => {
        const data = doc.data();
        const id = doc.id;
        medicines.push({ id, ...data });

        // Stats
        totalMedicines++;
        const stock = data.stock || 0;

        // Dashboard Logic (Out of Stock = 0, Low < 20)
        if (stock === 0) dashOutOfStock++;
        else if (stock < 20) dashLowStock++;

        // Inventory Logic (Critical <= 5, Low > 5 & < 20, Healthy >= 20)
        if (stock <= 5) invCritical++;
        else if (stock < 20) invLow++;
        else invHealthy++;

        renderMedicineRow(id, data);
        renderPriceRow(id, data);
        renderInventoryRow(id, data);
    });

    // NOTE: Counters only reflect the loaded limit (50) now
    updateDashboardCounters(totalMedicines, dashLowStock, dashOutOfStock);
    updateInventoryCounters(invCritical, invLow, invHealthy);
});

function updateInventoryCounters(critical, low, healthy) {
    const invCards = document.querySelectorAll('#inventory .grid > div');
    if (invCards.length >= 3) {
        // Critical Stock
        invCards[0].querySelector('p.text-2xl').textContent = `${critical} Items`;
        // Low Stock
        invCards[1].querySelector('p.text-2xl').textContent = `${low} Items`;
        // Healthy Stock
        invCards[2].querySelector('p.text-2xl').textContent = `${healthy} Items`;
    }
}




function updateDashboardCounters(total, low, out) {
    // We need to find the specific cards. The layout is grid-cols-4.
    // 1st: Total
    // 2nd: Low
    // 3rd: Out
    const cards = document.querySelectorAll('#dashboard .grid.grid-cols-1.sm\\:grid-cols-2.lg\\:grid-cols-4 > div');
    if (cards.length >= 3) {
        cards[0].querySelector('h3').textContent = total.toLocaleString();
        cards[1].querySelector('h3').textContent = low;
        cards[2].querySelector('h3').textContent = out;
    }
}

// --- Render Functions ---

function renderMedicineRow(id, data) {
    let statusBadge = '';
    let stock = data.stock || 0;
    let stockClass = '';

    if (stock === 0) {
        statusBadge = '<span class="px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">Out of Stock</span>';
        stockClass = 'text-red-600 font-bold';
    } else if (stock < 20) {
        statusBadge = '<span class="px-2 py-0.5 rounded text-xs font-medium bg-orange-100 text-orange-700">Low Stock</span>';
        stockClass = 'text-orange-600 font-bold';
    } else {
        statusBadge = '<span class="px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700">Active</span>';
        stockClass = '';
    }

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 group';
    tr.innerHTML = `
        <td class="px-4 py-2 font-mono text-xs text-slate-400">#${id.substr(0, 6)}</td>
        <td class="px-4 py-2 font-medium text-slate-800">${data.name}</td>
        <td class="px-4 py-2 text-slate-600">${data.type}</td>
        <td class="px-4 py-2 text-slate-600">${data.powerMg}mg</td>
        <td class="px-4 py-2 text-right font-mono">${Number(data.price).toFixed(2)}</td>
        <td class="px-4 py-2 text-center ${stockClass}">${stock}</td>
        <td class="px-4 py-2">${statusBadge}</td>
        <td class="px-4 py-2 text-right">
            <button class="text-primary-600 hover:text-primary-800 mr-2 edit-btn" title="Edit"><i class="fa-solid fa-pen-to-square"></i></button>
            <button class="text-red-500 hover:text-red-700 opacity-0 group-hover:opacity-100 transition-opacity delete-btn" title="Delete"><i class="fa-solid fa-trash"></i></button>
        </td>
    `;

    tr.querySelector('.edit-btn').addEventListener('click', () => window.editMedicine(id));
    tr.querySelector('.delete-btn').addEventListener('click', () => window.deleteMedicine(id));

    medicinesTableBody.appendChild(tr);
}

function renderPriceRow(id, data) {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
        <td class="px-4 py-2 font-medium text-slate-800">${data.name}</td>
        <td class="px-4 py-2 text-slate-500 font-mono text-xs">${id.substr(0, 8)}</td>
        <td class="px-4 py-2 font-mono text-slate-600">${Number(data.price).toFixed(2)}</td>
        <td class="px-4 py-1">
            <input type="number" data-id="${id}" step="0.01" class="price-update-input w-24 p-1 border border-slate-300 rounded-sm text-right font-mono focus:border-primary-500 outline-none" value="${Number(data.price).toFixed(2)}">
        </td>
        <td class="px-4 py-2 text-slate-400 text-xs price-diff">-</td>
    `;

    const input = tr.querySelector('input');
    const diffCell = tr.querySelector('.price-diff');

    input.addEventListener('input', () => {
        const newP = Number(input.value);
        const oldP = Number(data.price);
        if (newP !== oldP && oldP > 0) {
            const diff = ((newP - oldP) / oldP) * 100;
            diffCell.textContent = (diff > 0 ? '+' : '') + diff.toFixed(1) + '%';
            diffCell.className = 'px-4 py-2 text-xs font-bold ' + (diff > 0 ? 'text-green-600' : 'text-red-600');
        } else {
            diffCell.textContent = '-';
            diffCell.className = 'px-4 py-2 text-slate-400 text-xs';
        }
    });

    pricesTableBody.appendChild(tr);
}

function renderInventoryRow(id, data) {
    let stock = data.stock || 0;
    let stockColorClass = '';
    let statusDotClass = '';

    if (stock === 0) {
        stockColorClass = 'text-red-600';
        statusDotClass = 'bg-red-500';
    } else if (stock < 20) {
        stockColorClass = 'text-orange-600';
        statusDotClass = 'bg-orange-500';
    } else {
        statusDotClass = 'bg-green-500';
    }

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50';
    tr.innerHTML = `
        <td class="px-4 py-2 font-medium text-slate-800">${data.name}</td>
        <td class="px-4 py-2 text-slate-500 text-xs">${data.type}</td>
        <td class="px-4 py-2 text-center font-mono font-bold ${stockColorClass}">${stock}</td>
        <td class="px-4 py-2 text-center font-mono text-slate-500">20</td>
        <td class="px-4 py-2 text-center"><span class="inline-block w-2 h-2 rounded-full ${statusDotClass}"></span></td>
        <td class="px-4 py-2 text-right">
            <div class="flex items-center justify-end space-x-1">
                <input type="number" class="w-16 p-1 border border-slate-300 rounded-sm text-center text-xs qty-input" placeholder="+Qty">
                <button class="p-1 bg-slate-200 hover:bg-slate-300 rounded-sm text-slate-700 quick-add-btn"><i class="fa-solid fa-check"></i></button>
            </div>
        </td>
    `;

    const qtyInput = tr.querySelector('.qty-input');
    tr.querySelector('.quick-add-btn').addEventListener('click', () => {
        const qty = Number(qtyInput.value);
        if (qty > 0) window.quickAddStock(id, qty);
    });

    inventoryTableBody.appendChild(tr);
}


// --- Actions ---



// Handle Add/Edit Form Submission
addMedicineForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const submitBtn = document.querySelector('button[form="addMedicineForm"]');
    const originalBtnText = submitBtn.innerText;
    submitBtn.innerText = 'Saving...';
    submitBtn.disabled = true;

    try {
        const formData = new FormData(addMedicineForm);
        const isActiveVal = formData.get('isActive') === 'on';

        const medicineData = {
            name: formData.get('name'),
            manufacturer: formData.get('manufacturer'),
            type: formData.get('type'),
            powerMg: Number(formData.get('powerMg')),
            imageUrl: formData.get('imageUrl'),
            price: Number(formData.get('price')),
            perStrip: Number(formData.get('perStrip')),
            description: formData.get('description'),
            uses: formData.get('uses'),
            dosage: formData.get('dosage'),
            sideEffects: formData.get('sideEffects'),
            precautions: formData.get('precautions'),
            alternatives: formData.get('alternatives') ? formData.get('alternatives').split(',').map(s => s.trim()).filter(s => s) : [],
            stock: Number(formData.get('stock') || 0),
            isActive: isActiveVal
        };

        // Basic validation
        if (!medicineData.name || !medicineData.price) {
            throw new Error("Medicine Name and Price are required!");
        }

        if (currentEditId) {
            // Update existing
            await updateDoc(doc(db, "medicines", currentEditId), medicineData);

            alert("Medicine updated successfully!");
        } else {
            // Create new
            medicineData.createdAt = serverTimestamp();
            const newRef = doc(collection(db, "medicines"));
            await setDoc(newRef, medicineData);

            alert("Medicine added successfully!");
        }

        resetForm();
        showSection('medicines');

    } catch (error) {
        console.error("Error saving medicine: ", error);
        alert('Failed to save medicine: ' + error.message);
    } finally {
        submitBtn.innerText = originalBtnText;
        submitBtn.disabled = false;
    }
});

// Bulk Price Save
if (saveAllPricesBtn) {
    saveAllPricesBtn.addEventListener('click', async () => {
        const inputs = document.querySelectorAll('.price-update-input');
        let updateCount = 0;
        const promises = [];

        inputs.forEach(input => {
            const id = input.dataset.id;
            const newPrice = Number(input.value);
            const originalPrice = medicines.find(m => m.id === id)?.price;

            if (originalPrice !== undefined && newPrice !== Number(originalPrice)) {
                promises.push(updateDoc(doc(db, "medicines", id), { price: newPrice }));

                updateCount++;
            }
        });

        if (updateCount > 0) {
            await Promise.all(promises);
            alert(`Updated ${updateCount} prices.`);
        } else {
            alert("No changes detected.");
        }
    });
}

// --- Global Functions (Attached to Window) ---

window.deleteMedicine = async (id) => {
    if (confirm("Are you sure you want to delete this medicine?")) {
        try {
            await deleteDoc(doc(db, "medicines", id));

        } catch (error) {
            console.error("Error deleting:", error);
            alert("Error deleting medicine: " + error.message);
        }
    }
};

window.editMedicine = (id) => {
    const medicine = medicines.find(m => m.id === id);
    if (!medicine) return;

    currentEditId = id;

    // Populate form
    const form = document.getElementById('addMedicineForm');
    form.elements['name'].value = medicine.name;
    form.elements['manufacturer'].value = medicine.manufacturer;

    // Handle Radio Buttons for Type
    if (medicine.type) {
        const radio = form.querySelector(`input[name="type"][value="${medicine.type}"]`);
        if (radio) radio.checked = true;
    }

    form.elements['powerMg'].value = medicine.powerMg;
    form.elements['imageUrl'].value = medicine.imageUrl;
    form.elements['price'].value = medicine.price;
    form.elements['perStrip'].value = medicine.perStrip;
    form.elements['description'].value = medicine.description;
    form.elements['uses'].value = medicine.uses;
    form.elements['dosage'].value = medicine.dosage;
    form.elements['sideEffects'].value = medicine.sideEffects;
    form.elements['precautions'].value = medicine.precautions;
    form.elements['alternatives'].value = medicine.alternatives ? medicine.alternatives.join(', ') : '';
    form.elements['stock'].value = medicine.stock !== undefined ? medicine.stock : 0;
    form.elements['isActive'].checked = medicine.isActive;

    // Update UI
    const headerFunc = document.querySelector('#add-medicine h3');
    if (headerFunc) headerFunc.textContent = "Edit Medicine";
    const submitBtn = document.querySelector('button[form="addMedicineForm"]');
    if (submitBtn) submitBtn.innerText = "Update Medicine";

    showSection('add-medicine');
};

window.quickAddStock = async (id, qty) => {
    if (!qty || qty <= 0) return;

    try {
        await updateDoc(doc(db, "medicines", id), {
            stock: increment(qty)
        });

    } catch (error) {
        console.error("Stock update error:", error);
        alert("Failed to update stock: " + error.message);
    }
};

function resetForm() {
    addMedicineForm.reset();
    currentEditId = null;
    const headerFunc = document.querySelector('#add-medicine h3');
    if (headerFunc) headerFunc.textContent = "Add New Medicine";
    const submitBtn = document.querySelector('button[form="addMedicineForm"]');
    if (submitBtn) submitBtn.innerText = "Save Medicine";
}

window.showSection = function (sectionId) {
    if (sectionId === 'medicines') {
        resetForm();
    }

    document.querySelectorAll('.content-section').forEach(el => {
        el.classList.add('hidden');
    });

    document.getElementById(sectionId).classList.remove('hidden');

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('bg-slate-800', 'text-white', 'border-primary-500');
        btn.classList.add('border-transparent');

        if (btn.dataset.target === sectionId) {
            btn.classList.add('bg-slate-800', 'text-white', 'border-primary-500');
            btn.classList.remove('border-transparent');
        }
    });

    const titles = {
        'dashboard': 'Dashboard Overview',
        'medicines': 'Medicines Management',
        'add-medicine': 'Add New Medicine',
        'bulk-upload': 'Bulk Upload Medicines',
        'prices': 'Price Management',
        'inventory': 'Inventory Control',
        'settings': 'System Settings'
    };
    const titleEl = document.getElementById('page-title');
    if (titleEl) titleEl.textContent = titles[sectionId] || 'PharmaAdmin';
}

// --- BULK UPLOAD EXCEL LOGIC ---
const allowedColumns = [
    "alternatives", "description", "dosage", "imageUrl", "isActive",
    "manufacturer", "name", "perStrip", "powerMg", "precautions",
    "price", "sideEffects", "stock", "type", "uses"
];

let bulkValidRows = [];

const btnValidateExcel = document.getElementById('btnValidateExcel');
const bulkExcelFile = document.getElementById('bulkExcelFile');
const bulkPreviewContainer = document.getElementById('bulkPreviewContainer');
const bulkPreviewBody = document.getElementById('bulkPreviewBody');
const bulkStatsCount = document.getElementById('bulkStatsCount');
const btnUploadValid = document.getElementById('btnUploadValid');

if (btnValidateExcel) {
    btnValidateExcel.addEventListener('click', () => {
        const file = bulkExcelFile.files[0];
        if (!file) {
            alert('Please select an Excel file first.');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = window.XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];

                // Read headers first to reject file if extra columns exist
                const headers = window.XLSX.utils.sheet_to_json(worksheet, { header: 1 })[0] || [];

                const extraColumns = headers.filter(h => !allowedColumns.includes(h));
                if (extraColumns.length > 0) {
                    alert(`File rejected! Extra or invalid columns found: ${extraColumns.join(', ')}`);
                    return;
                }

                // Parse into JSON objects
                const rawRows = window.XLSX.utils.sheet_to_json(worksheet, { defval: "" });

                if (rawRows.length === 0) {
                    alert('File is empty.');
                    return;
                }

                if (rawRows.length > 200) {
                    alert('File exceeds maximum allowed rows (200). Please process in smaller batches to prevent mass abuse.');
                    return;
                }

                bulkValidRows = [];
                let invalidCount = 0;
                let validCount = 0;
                bulkPreviewBody.innerHTML = '';

                // Prepare a Set for lowercased existing names
                const existingNames = new Set(medicines.map(m => (m.name || '').toLowerCase()));
                const inExcelNames = new Set(); // To prevent duplicates within the same file

                for (let j = 0; j < rawRows.length; j++) {
                    const row = rawRows[j];
                    let isValid = true;
                    let errors = [];
                    let parsedData = {};

                    // Ensure no arbitrary fields are included
                    Object.keys(row).forEach(key => {
                        if (!allowedColumns.includes(key)) {
                            delete row[key];
                        }
                    });

                    // Validate Name
                    if (row.name === undefined || String(row.name).trim() === '') {
                        isValid = false;
                        errors.push("Missing 'name'");
                    } else {
                        let nameStr = String(row.name).trim().replace(/<[^>]*>?/gm, '');
                        if (nameStr.length < 2 || nameStr.length > 100) {
                            isValid = false;
                            errors.push("Name must be 2-100 characters");
                        } else {
                            parsedData.name = nameStr;
                        }
                    }

                    // Validate Price
                    const priceVal = Number(row.price);
                    if (row.price === undefined || row.price === "" || isNaN(priceVal) || priceVal <= 0 || priceVal >= 100000) {
                        isValid = false;
                        errors.push("Invalid 'price' (must be >0 and <100000)");
                    } else {
                        parsedData.price = priceVal;
                    }

                    // Validate Stock
                    let stockVal = 0;
                    if (row.stock !== undefined && row.stock !== "") {
                        stockVal = Number(row.stock);
                        if (!Number.isInteger(stockVal) || stockVal < 0 || stockVal > 10000) {
                            isValid = false;
                            errors.push("Invalid 'stock' (must be 0-10000 integer)");
                        } else {
                            parsedData.stock = stockVal;
                        }
                    } else {
                        parsedData.stock = 0;
                    }

                    // Validate image URL
                    if (row.imageUrl !== undefined && row.imageUrl !== "") {
                        const urlStr = String(row.imageUrl).trim();
                        const urlPattern = /^https:\/\//i;
                        if (!urlPattern.test(urlStr) || urlStr.toLowerCase().includes('javascript:') || urlStr.toLowerCase().includes('data:')) {
                            isValid = false;
                            errors.push("Invalid 'imageUrl' (must be HTTPS only)");
                        } else {
                            parsedData.imageUrl = urlStr;
                        }
                    } else {
                        parsedData.imageUrl = "";
                    }

                    // Validate Description
                    if (row.description !== undefined && row.description !== "") {
                        let descStr = String(row.description).trim().replace(/<[^>]*>?/gm, '');
                        if (descStr.length > 500) {
                            isValid = false;
                            errors.push("Description max length is 500");
                        } else {
                            parsedData.description = descStr;
                        }
                    } else {
                        parsedData.description = "";
                    }

                    if (row.type === undefined || String(row.type).trim() === '') {
                        isValid = false;
                        errors.push("Missing 'type'");
                    } else {
                        parsedData.type = String(row.type).trim().replace(/<[^>]*>?/gm, '');
                    }

                    // Strict Type checks & parsed assignment
                    if (isValid) {
                        // Duplicate check
                        const lowerName = parsedData.name.toLowerCase();
                        if (existingNames.has(lowerName)) {
                            isValid = false;
                            errors.push("Duplicate in Database");
                        } else if (inExcelNames.has(lowerName)) {
                            isValid = false;
                            errors.push("Duplicate in Excel");
                        } else {
                            inExcelNames.add(lowerName);
                        }

                        if (row.powerMg !== undefined && row.powerMg !== "") {
                            if (isNaN(row.powerMg)) { isValid = false; errors.push("Invalid 'powerMg'"); }
                            else parsedData.powerMg = Number(row.powerMg);
                        }
                        if (row.perStrip !== undefined && row.perStrip !== "") {
                            if (isNaN(row.perStrip)) { isValid = false; errors.push("Invalid 'perStrip'"); }
                            else parsedData.perStrip = Number(row.perStrip);
                        }

                        if (row.isActive !== undefined && row.isActive !== "") {
                            if (typeof row.isActive === 'boolean') {
                                parsedData.isActive = row.isActive;
                            } else if (String(row.isActive).toLowerCase() === 'true' || row.isActive === 1) {
                                parsedData.isActive = true;
                            } else if (String(row.isActive).toLowerCase() === 'false' || row.isActive === 0) {
                                parsedData.isActive = false;
                            } else {
                                isValid = false;
                                errors.push("Invalid 'isActive'");
                            }
                        } else {
                            parsedData.isActive = false;
                        }

                        if (row.alternatives !== undefined && row.alternatives !== "") {
                            parsedData.alternatives = String(row.alternatives).replace(/<[^>]*>?/gm, '').split(',').map(s => s.trim()).filter(s => s);
                        } else {
                            parsedData.alternatives = [];
                        }

                        // Text fields remaining
                        const textFields = ["dosage", "manufacturer", "precautions", "sideEffects", "uses"];
                        textFields.forEach(f => {
                            if (row[f] !== undefined && row[f] !== "") {
                                parsedData[f] = String(row[f]).replace(/<[^>]*>?/gm, '').trim();
                            }
                        });
                    }

                    // Row UI
                    const tr = document.createElement('tr');
                    tr.className = isValid ? 'bg-white' : 'bg-red-50';
                    const statusHtml = isValid
                        ? '<span class="px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700"><i class="fa-solid fa-check"></i> Valid</span>'
                        : '<span class="px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700"><i class="fa-solid fa-xmark"></i> Invalid</span>';

                    tr.innerHTML = `
                        <td class="px-4 py-2">${statusHtml}</td>
                        <td class="px-4 py-2 font-medium">${parsedData.name || row.name || '-'}</td>
                        <td class="px-4 py-2 text-xs">${parsedData.type || row.type || '-'}</td>
                        <td class="px-4 py-2 font-mono">${parsedData.price || row.price || '-'}</td>
                        <td class="px-4 py-2 text-xs ${isValid ? 'text-slate-500' : 'text-red-600 font-medium'} max-w-xs truncate" title="${errors.join(', ')}">
                            ${isValid ? 'Ready to upload' : errors.join(', ')}
                        </td>
                    `;
                    bulkPreviewBody.appendChild(tr);

                    if (isValid) {
                        bulkValidRows.push({ ...parsedData });
                        validCount++;
                    } else {
                        invalidCount++;
                    }
                }

                if (invalidCount > 50) {
                    alert('Too many invalid rows detected (>' + 50 + '). Upload aborted automatically to maintain data integrity.');
                    bulkValidRows = [];
                    btnUploadValid.disabled = true;
                    bulkPreviewBody.innerHTML = '';
                    bulkStatsCount.textContent = `Upload blocked: Excessive invalid data.`;
                    return;
                }

                bulkStatsCount.textContent = `Total: ${rawRows.length} | Valid: ${validCount} | Invalid: ${invalidCount}`;
                bulkPreviewContainer.classList.remove('hidden');

                if (validCount > 0) {
                    btnUploadValid.disabled = false;
                } else {
                    btnUploadValid.disabled = true;
                }

            } catch (err) {
                console.error(err);
                alert("Error processing Excel file. Make sure it's valid.");
            }
        };
        reader.readAsArrayBuffer(file);
    });
}

if (btnUploadValid) {
    btnUploadValid.addEventListener('click', async () => {
        if (bulkValidRows.length === 0) return;

        if (!confirm(`Are you sure you want to upload ${bulkValidRows.length} medicines?`)) return;

        const originalText = btnUploadValid.innerHTML;
        btnUploadValid.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Uploading...';
        btnUploadValid.disabled = true;

        try {
            // Using Promise.all for batch upload as requested
            const promises = bulkValidRows.map(data => {
                data.createdAt = serverTimestamp();
                const newRef = doc(collection(db, "medicines"));
                return setDoc(newRef, data);
            });

            await Promise.all(promises);

            alert(`Successfully uploaded ${bulkValidRows.length} medicines!`);

            // Reset
            bulkValidRows = [];
            bulkPreviewBody.innerHTML = '';
            bulkPreviewContainer.classList.add('hidden');
            bulkExcelFile.value = '';
            btnUploadValid.disabled = true;

            // Optional: Show medicines list
            showSection('medicines');

        } catch (error) {
            console.error("Bulk upload error:", error);
            alert("Error during bulk upload: " + error.message);
        } finally {
            btnUploadValid.innerHTML = originalText;
            if (bulkValidRows.length > 0) btnUploadValid.disabled = false;
        }
    });
}