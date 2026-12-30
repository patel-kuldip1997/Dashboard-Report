export const DEFAULT_REPORT_ATTRIBUTES = {
  'ro-allocation-dsm': {
    'Created At': ['Created At', 'Pick Up Date', 'Lifting Target Date', 'RO date'],
    'District': ['District', 'district_name', 'TP District'],
    'RO ID': ['RO ID', 'ro_id'],
    'RO Number': ['RO Number', 'ro_number'],
    'Reference Number': ['Reference Number', 'Reference No', 'Ref No'],
    'Destination Godown': ['Destination Godown', 'dest_loc'],
    'Lifting Target Qty Allocated': ['Lifting Target Qty Allocated', 'Target Qty', 'target_qty'],
    'final_quan_allocated_obj': ['final_quan_allocated_obj', 'Final Qty', 'final_qty']
  },
  'first-mile-epod': {
    'Reference Number': ['Reference Number', 'Reference No', 'Ref No'],
    'EPOD status': ['EPOD status', 'EPOD_status'],
    'TP date': ['TP date', 'TP Date'],
    'District': ['District']
  },
  'last-mile-vehicle-assigned': {
    'Reference Number': ['Reference Number', 'Reference No', 'DC No'],
    'DC Creation Date': ['DC Creation Date', 'Creation Date'],
    'Created At': ['Created At', 'Created Date'],
    'District': ['District', 'TP District'],
    'LR Number': ['LR Number', 'LR No'],
    'FPS Name': ['FPS Name'],
    'Area ID/FPS Name': ['Area ID/FPS Name', 'Area ID', 'Area'],
    'GSCSCL Godown': ['GSCSCL Godown', 'Godown'],
    'Transporter Name': ['Transporter Name', 'Transporter'],
    'Vehicle Number User': ['Vehicle Number User', 'Vehicle Number', 'Vehicle No'],
    'EPOD Status': ['EPOD Status', 'Status'],
    'Total DC Qty(Kg)': ['Total DC Qty(Kg)', 'Total DC Qty', 'Qty'],
    'time_of_start_trip': ['time_of_start_trip', 'Time of Start Trip', 'Start Trip Time'],
    'Time of Delivery': ['Time of Delivery', 'Delivery Time'],
    'update_deliver_date_time1': ['update_deliver_date_time1', 'Update Deliver Date Time', 'Deliver Date Time']
  },
  'lifting-report': {
    'Reference Number': ['Reference Number', 'Reference No'],
    'District': ['District', 'TP District'],
    'TP Creation Mode': ['TP Creation Mode', 'created_from'],
    'Final Quantity Allocated': ['Final Quantity Allocated', 'TP Qty (MT)', 'TP Qty', 'Net Weight', 'Lifted Qty', 'Qty (MT)', 'Quantity'],
    'Vehicle Number': ['Vehicle Number', 'Vehicle No'],
    'Driver Status': ['Driver Status'],
    'EPOD status': ['EPOD status'],
    'Commodity': ['Commodity', 'Commodity Name', 'Commodity ID/Name', 'Item Name', 'item', 'Item', 'Commodity_Name', 'commodity_name'],
    'Start Trip Photo': ['Start Trip Photo', 'Start Trip Image', 'Start Photo', 'start_trip_image', 'start_trip_photo', 'Start Image', 'Driver Start Trip Photo', 'Start Trip Photo URL'],
    'End Trip Photo': ['End Trip Photo', 'End Trip Image', 'End Trip Image - EPOD', 'EPOD Photo', 'EPOD Image', 'Delivered Photo', 'Delivered Image', 'End Photo', 'end_trip_photo', 'end_trip_image', 'End Trip Photo URL']
  },
  'vehicle-assigned': {
    'Reference Number': ['Reference Number', 'Reference No'],
    'District': ['District', 'TP District'],
    'TP Date': ['TP Date', 'TP date']
  },
  'weighbridge-report': {
    'Weighbridge ID': ['Weighbridge ID', 'weighbridge_id'],
    'TP date': ['TP date', 'TP Date'],
    'District': ['District'],
    'Destination Godown': ['Destination Godown'],
    'EPOD status': ['EPOD status'],
    'Commodity': ['Commodity', 'Commodity Name', 'Commodity ID/Name', 'Item Name', 'item', 'Item', 'Commodity_Name', 'commodity_name'],
    'Start Trip Photo': ['Start Trip Photo', 'Start Trip Image', 'Start Photo', 'start_trip_image', 'start_trip_photo', 'Start Image', 'Driver Start Trip Photo', 'Start Trip Photo URL'],
    'End Trip Photo': ['End Trip Photo', 'End Trip Image', 'End Trip Image - EPOD', 'EPOD Photo', 'EPOD Image', 'Delivered Photo', 'Delivered Image', 'End Photo', 'end_trip_photo', 'end_trip_image', 'End Trip Photo URL']
  },
  'last-mile-epod': {
    'District': ['District', 'TP District', 'Godown District', 'district', 'district_name'],
    'GSCSCL Godown': ['GSCSCL Godown', 'Godown Name', 'Godown', 'Destination Godown', 'Lifting Location Name', 'godown_name', 'godown', 'Taluka Godown'],
    'Transporter Name': ['Transporter Name', 'Transporter', 'DSD Transporter Name', 'transporter_name', 'transporter'],
    'Trip Status': ['Trip Status', 'Current Status', 'Status', 'Driver Status', 'Trip State', 'Stage', 'Delivery Status', 'Trip Current Status', 'trip_status', 'driver_status'],
    'trip_end_datetime': ['trip_end_datetime', 'Trip End Datetime', 'Trip End Date Time', 'trip_end_date_time', 'end_trip_datetime', 'End Trip Date Time', 'End Trip Date', 'Trip End Time', 'end_trip_time', 'End Date Time', 'Trip End'],
    'LR Number': ['LR Number', 'LR Numbe', 'LR No', 'LR No.', 'lr_number', 'lr_no', 'LR', 'LR NO', 'LR NO.', 'lr', 'LR#', 'trip_id', 'trip_no', 'Trip ID', 'Trip No', 'Trip Number', 'LR_Number', 'LR_No', 'lr_num', 'lrnumbe', 'lr number', 'lr numbe'],
    'DC Month': ['DC Month', 'dc_month', 'Month'],
    'DC Creation Date': ['DC Creation Date', 'DC Date', 'Creation Date', 'dc_creation_date', 'Trip Date', 'Date'],
    'Reference Number': ['Reference Number', 'Delivery Challan Number', 'DC No', 'Reference No'],
    'EPOD Status': ['EPOD Status', 'Status'],
    'IMEI At Start': ['IMEI At Start', 'Start IMEI', 'IMEI_Start'],
    'IMEI At End': ['IMEI At End', 'End IMEI', 'IMEI_End']
  },
  'last-mile-imei': {
    'Reference Number': ['Reference Number', 'Delivery Challan Number', 'DC No', 'Reference No'],
    'District': ['District', 'TP District', 'Godown District', 'district', 'district_name'],
    'DC Creation Date': ['DC Creation Date', 'DC Date', 'Creation Date', 'dc_creation_date', 'Trip Date', 'Date'],
    'GSCSCL Godown': ['GSCSCL Godown', 'Godown'],
    'Transporter Name': ['Transporter Name', 'Transporter', 'DSD Transporter Name'],
    'IMEI At Start': ['IMEI At Start', 'Start IMEI', 'IMEI_Start'],
    'IMEI At End': ['IMEI At End', 'End IMEI', 'IMEI_End']
  },
  'godown-to-miller': {
    'TP District': ['TP District', 'District'],
    'Lifting Location Name': ['Lifting Location Name'],
    'TP Destination Name': ['TP Destination Name'],
    'Vehicle Number': ['Vehicle Number', 'Vehicle No'],
    'TP Date': ['TP Date', 'TP date'],
    'Final Quantity Allocated': ['Final Quantity Allocated', 'Net Weight']
  },
  'miller-to-godown': {
    'GP Source Name': ['GP Source Name'],
    'GP Destination Name': ['GP Destination Name'],
    'District': ['District', 'TP District'],
    'Vehicle Number': ['Vehicle Number', 'Vehicle No'],
    'TP Date': ['TP Date', 'TP date'],
    'Final Quantity Allocated': ['Final Quantity Allocated', 'Net Weight'],
    'Godown EPOD Status': ['Godown EPOD Status', 'EPOD Status', 'EPOD status', 'epod_status'],
    'Driver Status': ['Driver Status', 'Driver status', 'Trip Status', 'Status', 'driver_status']
  },
  'multi-trip-analysis': {
    'Vehicle Number': ['Vehicle Number', 'Vehicle No', 'Truck No'],
    'Reference Number': ['Reference Number', 'Reference No'],
    'TP Date': ['TP Date', 'TP date']
  },
  'eta-route': {
    'Route Code': ['Route Code', 'Route_Code', 'Route'],
    'Origin_Lat': ['Origin_Lat', 'Origin Lat'],
    'Origin_Lng': ['Origin_Lng', 'Origin Lng'],
    'Origin_Lat_Origin_Lng': ['Origin_Lat_Origin_Lng', 'Origin Lat Origin Lng'],
    'Destination_Lat': ['Destination_Lat', 'Destination Lat'],
    'Destination_Lng': ['Destination_Lng', 'Destination Lng'],
    'Destination_Lat_Destination_Lng': ['Destination_Lat_Destination_Lng', 'Destination Lat Destination Lng'],
    'Actual_Time_Mins': ['Actual_Time_Mins', 'Transit Time(hh:mm)', 'Transit Time']
  },
  'penalty-epod': {
    'Reference Number': ['Reference Number', 'Reference No', 'Ref No', 'DC No'],
    'Penalty Hours': ['Penalty Hours', 'Penalty_Hours'],
    'Start_Trip': ['Start_Trip', 'Start Trip', 'Start Trip Time', 'time_of_start_trip'],
    'end_trip': ['end_trip', 'End Trip', 'End_Trip', 'Time of Delivery']
  },
  'last-mile-commodity': {
    'Reference Number': ['Reference Number', 'Reference No', 'Ref No'],
    'LR Number': ['LR Number', 'LR No', 'LR No.'],
    'District': ['District', 'DISTRICT', 'district'],
    'FPS Area ID': ['FPS Area ID', 'FPS AREA ID', 'fps area id'],
    'FPS id': ['FPS id', 'FPS ID', 'fps id'],
    'FPS Name': ['FPS Name', 'FPS NAME', 'fps name'],
    'Commodity': ['Commodity', 'Commodity Name', 'COMMODITY', 'ItemDesc'],
    'Quantity': ['Quantity', 'Qty', 'BilledQty', 'Net Weight'],
    'Transporter Name': ['Transporter Name', 'Transporter', 'transporter name'],
    'Scheme key/Name': ['Scheme key/Name', 'Scheme key', 'Scheme Name'],
    'Scheme name': ['Scheme name', 'Scheme Name'],
    'Scheme Master ID': ['Scheme Master ID', 'Scheme Master Id'],
    'Issue Id': ['Issue Id', 'Issue ID'],
    'Scheme Master Name': ['Scheme Master Name'],
    'Issue Date': ['Issue Date'],
    'Commodity ID/Name': ['Commodity ID/Name'],
    'No. of Bags/ Tin/Carton/Pouch': ['No. of Bags/ Tin/Carton/Pouch', 'No. of Bags'],
    'Bag/Tin/Carton/Pouch weight (in Kg)': ['Bag/Tin/Carton/Pouch weight (in Kg)', 'Bag weight']
  },
  'epod-photo-analysis': {
    'District': ['District', 'District Name', 'TP District', 'Godown District', 'district_name', 'district'],
    'GSCSCL Godown': ['GSCSCL Godown', 'Destination Godown', 'Godown Name', 'Godown', 'Lifting Location Name', 'Source Godown', 'godown_name', 'godown'],
    'Vehicle': ['Vehicle Number User', 'Vehicle Number', 'Vehicle', 'Vehicle No', 'Truck Number', 'vehicle_number', 'truck_number', 'Truck No', 'vehicle', 'Truck'],
    'Reference Number': ['Reference Number', 'Delivery Challan Number', 'DC Number', 'Reference No', 'Ref No', 'DC No', 'DC No.', 'Delivery Challan No', 'ref_no', 'dc_no', 'DC', 'Invoice No', 'Invoice Number'],
    'Start Trip Image': ['Start Trip Image', 'start_trip_photo', 'Start Trip Photo', 'Start Photo', 'Start Image', 'start_trip_image', 'Start Trip Photos', 'start trip photo', 'start trip image', 'Start Trip', 'Start Trip Link', 'start_trip_link', 'start_photo', 'start_image'],
    'End Trip Photo': ['end_trip_photo', 'End Trip Photo', 'end_trip_image', 'End Trip Image'],
    'EPOD Image': ['EPOD Image', 'Photo', 'photo', 'Delivered Photo', 'Delivered Image', 'Delivered Photos', 'delivered_photo', 'EPOD Photo', 'delivered image', 'epod_image', 'End Trip Image - EPOD', 'EPOD Photos', 'EPOD Link', 'epod_link', 'Delivered Link', 'delivered_image', 'epod_photo']
  },
  'image-gallery': {
    'District': ['District', 'District Name', 'TP District', 'Godown District', 'district_name', 'district'],
    'GSCSCL Godown': ['Destination Godown', 'GSCSCL Godown', 'Godown Name', 'Godown', 'Lifting Location Name', 'Source Godown', 'godown_name', 'godown'],
    'Vehicle': ['Vehicle Number', 'Vehicle Number User', 'Vehicle', 'Vehicle No', 'Truck Number', 'vehicle_number', 'truck_number', 'Truck No', 'vehicle', 'Truck'],
    'Reference Number': ['Reference Number', 'Delivery Challan Number', 'DC Number', 'Reference No', 'Ref No', 'DC No', 'DC No.', 'TP Number', 'RO Number'],
    'Start Trip Image': ['start_trip_photo', 'Start Trip Image', 'Start Trip Photo', 'Start Photo', 'Start Image', 'start_trip_image'],
    'End Trip Photo': ['end_trip_photo', 'End Trip Photo', 'end_trip_image', 'End Trip Image'],
    'EPOD Image': ['Photo', 'photo', 'EPOD Image', 'Delivered Photo', 'Delivered Image', 'EPOD Photo', 'epod_image'],
    'Signature': ['Signature', 'EPOD Signature', 'signature']
  },
  'login-activity': {
    'Branch': ['Branch', 'District', 'Branch Name', 'Office', 'branch', 'district'],
    'Branch Code': ['Branch Code', 'Code', 'branch_code', 'BranchCode'],
    'Field Executive': ['Field Executive', 'User', 'Username', 'User Name', 'Operator', 'field_executive', 'Executive'],
    'Date': ['Date', 'Login Date', 'Activity Date', 'date'],
    'Time': ['Time', 'Login Time', 'Activity Time', 'time'],
    'IP Address': ['IP Address', 'IP', 'ip_address', 'IPAddress'],
    'Activity Type': ['Activity Type', 'Activity', 'Action', 'Event Type', 'activity_type'],
    'User Agent': ['User Agent', 'Device', 'Browser', 'user_agent', 'UserAgent']
  },
  'lm-alerts': {
    'Reference Number': ['Reference Number', 'reference_number', 'Ref No'],
    'LM Alert Event Id': ['LM Alert Event Id', 'Alert Event Id', 'Event Id', 'lm_alert_event_id'],
    'LM Alert Type': ['LM Alert Type', 'Alert Type', 'lm_alert_type'],
    'LM Subscription ID': ['LM Subscription ID', 'Subscription ID', 'lm_subscription_id'],
    'Created At': ['Created At', 'created_at', 'Date'],
    'District': ['lm_district_ds', 'district', 'District'],
    'LM Vehicle Number': ['LM Vehicle Number', 'Vehicle Number', 'Vehicle No']
  },
  'lifting-against-allotment': {
    'Reference Number': ['Reference Number', 'Reference No', 'Ref No'],
    'RO ID': ['RO ID', 'ro_id', 'RO Id'],
    'RO Number': ['RO Number', 'ro_number', 'RO No'],
    'TP date': ['TP date', 'TP Date', 'tp_date', 'TP Creation Date'],
    'ro_month': ['ro_month', 'RO Month', 'Month'],
    'District': ['District', 'district_name', 'TP District'],
    'Commodity': ['Commodity', 'commodity_name', 'Commodity Name'],
    'Total RO Quantity(MT)': ['Total RO Quantity(MT)', 'Total RO Quantity (MT)', 'Total RO Qty(MT)', 'Total RO Quantity'],
    'Final Quantity Allocated': ['Final Quantity Allocated', 'Final Quantity Allocated(MT)', 'Final Qty Allocated'],
    'RO Quantity Left': ['RO Quantity Left', 'RO Qty Left', 'ro_qty_left'],
    'EPOD status': ['EPOD status', 'EPOD Status']
  }
};
