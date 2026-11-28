import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../CartContext';

const VEHICLES = [
  { id: 'tata-407', name: 'Tata 407', number: 'TN 99 Z 5999' },
  { id: 'tata-intra', name: 'Tata Intra', number: 'TN 66 AE 9599' },
  { id: 'tata-tipper', name: 'Tata Tipper', number: 'TN 38 DA 5999' },
];

const getSavedTransport = () => {
  try {
    const saved = localStorage.getItem('gdSelectedTransport');
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
};

const Transportation = () => {
  const navigate = useNavigate();
  const { cart } = useCart();

  const savedTransport = getSavedTransport();

  const [selectedVehicle, setSelectedVehicle] = useState(() => {
    if (savedTransport) {
      const matched = VEHICLES.find(
        (v) =>
          v.id === savedTransport.vehicleId ||
          v.number === savedTransport.vehicleNumber ||
          v.name === savedTransport.vehicleName
      );
      if (matched) return matched;
    }
    return VEHICLES[0];
  });

  const [fromLocation, setFromLocation] = useState(
    savedTransport?.pickupAddress || ''
  );
  const [toLocation, setToLocation] = useState(
    savedTransport?.dropAddress || ''
  );
  const [status, setStatus] = useState('');

  const fetchLocation = (field) => {
    if (!navigator.geolocation) {
      setStatus('Location feature is not supported by your browser.');
      return;
    }

    setStatus('Fetching your current location...');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          const data = await response.json();

          let preciseAddress = '';
          if (data.address) {
            const building = data.address.house_number || data.address.building || '';
            const street = data.address.road || '';
            const area = data.address.suburb || data.address.neighbourhood || '';
            const city = data.address.city || data.address.town || data.address.county || '';
            const pincode = data.address.postcode || '';

            preciseAddress = [building, street, area, city, pincode]
              .filter(Boolean)
              .join(', ');
          }

          const address =
            preciseAddress || data.display_name || `Lat: ${latitude}, Lng: ${longitude}`;

          if (field === 'from') {
            setFromLocation(address);
          } else {
            setToLocation(address);
          }
          setStatus('');
        } catch (error) {
          setStatus('Error finding address. Please type it manually.');
        }
      },
      () => {
        setStatus('Permission denied. Please allow location access in your browser or type manually.');
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  const handleConfirm = () => {
    if (!fromLocation.trim() || !toLocation.trim()) {
      setStatus('Please enter both pickup and drop-off locations.');
      return;
    }

    const transportData = {
      required: true,
      vehicleId: selectedVehicle.id,
      vehicleName: selectedVehicle.name,
      vehicleNumber: selectedVehicle.number,
      pickupAddress: fromLocation.trim(),
      dropAddress: toLocation.trim(),
    };

    localStorage.setItem('gdSelectedTransport', JSON.stringify(transportData));
    setStatus('');

    alert(
      `Transportation Confirmed!\n\nVehicle: ${selectedVehicle.name} (${selectedVehicle.number})\nFrom: ${transportData.pickupAddress}\nTo: ${transportData.dropAddress}`
    );

    if (cart && cart.length > 0) {
      navigate('/booking');
    } else {
      navigate('/products');
    }
  };

  const handleSkipTransportation = () => {
    localStorage.removeItem('gdSelectedTransport');
    setStatus('');
    navigate('/booking');
  };

  return (
    <div style={{ padding: '40px 20px', maxWidth: '650px', margin: '0 auto', fontFamily: 'sans-serif' }}>
      <h1 style={{ textAlign: 'center', color: '#333' }}>Transportation Details</h1>
      <p style={{ textAlign: 'center', color: '#666', marginBottom: '30px' }}>
        Optional: Select a vehicle and enter your pickup and drop-off locations, or skip to go straight to checkout.
      </p>

      <div style={{ backgroundColor: '#f9f9f9', padding: '25px', borderRadius: '10px', border: '1px solid #ddd' }}>
        {/* AVAILABLE VEHICLES */}
        <div style={{ marginBottom: '25px' }}>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '10px' }}>
            Select Vehicle:
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
            {VEHICLES.map((vehicle) => {
              const isSelected = selectedVehicle.id === vehicle.id;
              return (
                <div
                  key={vehicle.id}
                  onClick={() => setSelectedVehicle(vehicle)}
                  style={{
                    padding: '14px',
                    borderRadius: '8px',
                    border: isSelected ? '2px solid #0056b3' : '1px solid #ccc',
                    backgroundColor: isSelected ? '#e8f1fc' : '#fff',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div style={{ fontWeight: 'bold', fontSize: '16px', color: '#222', marginBottom: '6px' }}>
                    🚚 {vehicle.name}
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: '600', color: '#0056b3', letterSpacing: '0.5px' }}>
                    {vehicle.number}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* FROM LOCATION (Pickup) */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '8px' }}>
            From (Pickup Location):
          </label>
          <div style={{ display: 'flex', gap: '10px' }}>
            <input
              type="text"
              value={fromLocation}
              onChange={(e) => setFromLocation(e.target.value)}
              placeholder="Type pickup address or use GPS..."
              style={{ flex: 1, padding: '10px', borderRadius: '5px', border: '1px solid #ccc' }}
            />
            <button
              type="button"
              onClick={() => fetchLocation('from')}
              style={{ padding: '10px 15px', backgroundColor: '#0056b3', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' }}
            >
              📍 Get My Location
            </button>
          </div>
        </div>

        {/* TO LOCATION (Drop) */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '8px' }}>
            To (Drop Location):
          </label>
          <div style={{ display: 'flex', gap: '10px' }}>
            <input
              type="text"
              value={toLocation}
              onChange={(e) => setToLocation(e.target.value)}
              placeholder="Type drop-off address or use GPS..."
              style={{ flex: 1, padding: '10px', borderRadius: '5px', border: '1px solid #ccc' }}
            />
            <button
              type="button"
              onClick={() => fetchLocation('to')}
              style={{ padding: '10px 15px', backgroundColor: '#0056b3', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' }}
            >
              📍 Get My Location
            </button>
          </div>
        </div>

        {/* STATUS MESSAGE */}
        {status && (
          <p style={{ color: '#d9534f', fontSize: '14px', textAlign: 'center', fontWeight: 'bold' }}>
            {status}
          </p>
        )}

        {/* ACTION BUTTONS */}
        <div style={{ display: 'flex', gap: '12px', marginTop: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleConfirm}
            style={{ flex: 1, minWidth: '200px', padding: '12px', backgroundColor: '#28a745', color: 'white', border: 'none', borderRadius: '5px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer' }}
          >
            Confirm Transportation
          </button>
          <button
            type="button"
            onClick={handleSkipTransportation}
            style={{ flex: 1, minWidth: '220px', padding: '12px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '5px', fontSize: '15px', fontWeight: 'bold', cursor: 'pointer' }}
          >
            Skip Transportation / Proceed to Checkout →
          </button>
        </div>
      </div>
    </div>
  );
};

export default Transportation;