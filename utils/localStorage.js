/**
 * StorageManager - Utility untuk manage localStorage
 * Memudahkan save, load, dan delete data dari browser storage
 */
class StorageManager {
    constructor() {
        this.storage = window.localStorage;
    }

    /**
     * Save data ke localStorage
     * @param {string} key - Key untuk menyimpan data
     * @param {any} value - Value yang akan disimpan (akan di-stringify jika object)
     * @returns {boolean} - True jika berhasil
     */
    save(key, value) {
        try {
            const jsonValue = JSON.stringify(value);
            this.storage.setItem(key, jsonValue);
            return true;
        } catch (error) {
            console.error('Error saving to localStorage:', error);
            return false;
        }
    }

    /**
     * Load data dari localStorage
     * @param {string} key - Key untuk mengambil data
     * @returns {any} - Data yang tersimpan atau null jika tidak ada
     */
    load(key) {
        try {
            const item = this.storage.getItem(key);
            return item ? JSON.parse(item) : null;
        } catch (error) {
            console.error('Error loading from localStorage:', error);
            return null;
        }
    }

    /**
     * Delete data dari localStorage
     * @param {string} key - Key yang akan dihapus
     * @returns {boolean} - True jika berhasil
     */
    delete(key) {
        try {
            this.storage.removeItem(key);
            return true;
        } catch (error) {
            console.error('Error deleting from localStorage:', error);
            return false;
        }
    }

    /**
     * Clear semua data dari localStorage
     * @returns {boolean} - True jika berhasil
     */
    clear() {
        try {
            this.storage.clear();
            return true;
        } catch (error) {
            console.error('Error clearing localStorage:', error);
            return false;
        }
    }

    /**
     * Check apakah key ada di localStorage
     * @param {string} key - Key yang dicek
     * @returns {boolean}
     */
    exists(key) {
        return this.storage.getItem(key) !== null;
    }

    /**
     * Get semua keys dari localStorage
     * @returns {array} - Array of keys
     */
    getAllKeys() {
        const keys = [];
        for (let i = 0; i < this.storage.length; i++) {
            keys.push(this.storage.key(i));
        }
        return keys;
    }

    /**
     * Get jumlah item di localStorage
     * @returns {number}
     */
    getSize() {
        return this.storage.length;
    }
}